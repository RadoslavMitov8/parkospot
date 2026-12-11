using System.Net;
using System.Net.Http.Json;
using ParkingShare.Core.DTOs;

namespace ParkingShare.Tests;

public class AvailabilityTests : IClassFixture<TestWebAppFactory>
{
    private readonly TestWebAppFactory _factory;

    public AvailabilityTests(TestWebAppFactory factory) => _factory = factory;

    private static object Period(string day, string from, string to) => new { dayOfWeek = day, startTime = from, endTime = to };

    [Fact]
    public async Task Create_AsOwner_ThenPublicCanReadSchedule()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "av-owner1@test.com", "Owner");
        var space = await TestHelpers.CreateSpace(owner);

        var response = await owner.PostAsJsonAsync($"/api/parking-spaces/{space.Id}/availability", Period("Monday", "08:00", "18:00"));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var availability = await _factory.CreateClient()
            .GetFromJsonAsync<AvailabilityResponse>($"/api/parking-spaces/{space.Id}/availability");
        Assert.Equal("Europe/Sofia", availability!.TimeZone);
        var period = Assert.Single(availability.Periods);
        Assert.Equal(DayOfWeek.Monday, period.DayOfWeek);
        Assert.Equal("08:00", period.StartTime);
        Assert.Equal("18:00", period.EndTime);
    }

    [Fact]
    public async Task Create_MultiplePeriodsOnSameDay_WhenTheyDoNotOverlap()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "av-owner2@test.com", "Owner");
        var space = await TestHelpers.CreateSpace(owner);
        var url = $"/api/parking-spaces/{space.Id}/availability";

        var morning = await owner.PostAsJsonAsync(url, Period("Tuesday", "06:00", "12:00"));
        var afternoon = await owner.PostAsJsonAsync(url, Period("Tuesday", "12:00", "24:00"));

        Assert.Equal(HttpStatusCode.Created, morning.StatusCode);
        Assert.Equal(HttpStatusCode.Created, afternoon.StatusCode);
        var list = (await owner.GetFromJsonAsync<AvailabilityResponse>(url))!;
        Assert.Equal(2, list.Periods.Count);
        Assert.Equal("24:00", list.Periods.Last().EndTime);
    }

    [Theory]
    [InlineData("Monday", "18:00", "08:00")]   // start after end
    [InlineData("Monday", "09:00", "09:00")]   // zero length
    [InlineData("Monday", "8am", "10:00")]     // bad format
    [InlineData("Monday", "08:00", "25:00")]   // out of range
    [InlineData("Funday", "08:00", "10:00")]   // unknown day
    public async Task Create_WithInvalidPeriod_ReturnsBadRequest(string day, string from, string to)
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, $"av-invalid-{Guid.NewGuid():N}@test.com", "Owner");
        var space = await TestHelpers.CreateSpace(owner);

        var response = await owner.PostAsJsonAsync($"/api/parking-spaces/{space.Id}/availability", Period(day, from, to));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_OverlappingPeriod_ReturnsConflict_ButTouchingPeriodIsAllowed()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "av-overlap@test.com", "Owner");
        var space = await TestHelpers.CreateSpace(owner);
        var url = $"/api/parking-spaces/{space.Id}/availability";
        await owner.PostAsJsonAsync(url, Period("Friday", "08:00", "12:00"));

        var overlapping = await owner.PostAsJsonAsync(url, Period("Friday", "11:00", "14:00"));
        var touching = await owner.PostAsJsonAsync(url, Period("Friday", "12:00", "14:00"));
        var otherDay = await owner.PostAsJsonAsync(url, Period("Saturday", "11:00", "14:00"));

        Assert.Equal(HttpStatusCode.Conflict, overlapping.StatusCode);
        Assert.Equal(HttpStatusCode.Created, touching.StatusCode);
        Assert.Equal(HttpStatusCode.Created, otherDay.StatusCode);
    }

    [Fact]
    public async Task Update_ChangesPeriod_AndRejectsOverlapWithAnotherPeriod()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "av-update@test.com", "Owner");
        var space = await TestHelpers.CreateSpace(owner);
        var url = $"/api/parking-spaces/{space.Id}/availability";
        var first = (await (await owner.PostAsJsonAsync(url, Period("Monday", "08:00", "10:00")))
            .Content.ReadFromJsonAsync<AvailabilityPeriodResponse>())!;
        await owner.PostAsJsonAsync(url, Period("Monday", "12:00", "14:00"));

        var ok = await owner.PutAsJsonAsync($"{url}/{first.Id}", Period("Monday", "07:00", "11:00"));
        var clash = await owner.PutAsJsonAsync($"{url}/{first.Id}", Period("Monday", "07:00", "13:00"));

        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        Assert.Equal("07:00", (await ok.Content.ReadFromJsonAsync<AvailabilityPeriodResponse>())!.StartTime);
        Assert.Equal(HttpStatusCode.Conflict, clash.StatusCode);
    }

    [Fact]
    public async Task Delete_RemovesPeriod_AndUnknownPeriodReturnsNotFound()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "av-delete@test.com", "Owner");
        var space = await TestHelpers.CreateSpace(owner);
        var url = $"/api/parking-spaces/{space.Id}/availability";
        var period = (await (await owner.PostAsJsonAsync(url, Period("Sunday", "08:00", "10:00")))
            .Content.ReadFromJsonAsync<AvailabilityPeriodResponse>())!;

        var deleted = await owner.DeleteAsync($"{url}/{period.Id}");
        var again = await owner.DeleteAsync($"{url}/{period.Id}");

        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, again.StatusCode);
        Assert.Empty((await owner.GetFromJsonAsync<AvailabilityResponse>(url))!.Periods);
    }

    [Fact]
    public async Task Modify_ByAnotherOwnerOrDriverOrAnonymous_IsRejected()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "av-real@test.com", "Owner");
        var (other, _) = await TestHelpers.RegisterAndAuthorize(_factory, "av-other@test.com", "Owner");
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "av-driver@test.com", "Driver");
        var space = await TestHelpers.CreateSpace(owner);
        var url = $"/api/parking-spaces/{space.Id}/availability";
        var period = (await (await owner.PostAsJsonAsync(url, Period("Monday", "08:00", "10:00")))
            .Content.ReadFromJsonAsync<AvailabilityPeriodResponse>())!;

        Assert.Equal(HttpStatusCode.Forbidden, (await other.PostAsJsonAsync(url, Period("Monday", "12:00", "14:00"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await other.PutAsJsonAsync($"{url}/{period.Id}", Period("Monday", "09:00", "10:00"))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await other.DeleteAsync($"{url}/{period.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await driver.PostAsJsonAsync(url, Period("Monday", "12:00", "14:00"))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await _factory.CreateClient().PostAsJsonAsync(url, Period("Monday", "12:00", "14:00"))).StatusCode);
    }

    [Fact]
    public async Task Availability_OfUnknownSpace_ReturnsNotFound()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "av-404@test.com", "Owner");

        Assert.Equal(HttpStatusCode.NotFound, (await _factory.CreateClient().GetAsync("/api/parking-spaces/999999/availability")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await owner.PostAsJsonAsync("/api/parking-spaces/999999/availability", Period("Monday", "08:00", "10:00"))).StatusCode);
    }

    [Fact]
    public async Task Availability_OfInactiveSpace_IsHiddenFromThePublic()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "av-hidden@test.com", "Owner");
        var space = await TestHelpers.CreateSpace(owner);
        await owner.DeleteAsync($"/api/parking-spaces/{space.Id}");

        var anonymous = await _factory.CreateClient().GetAsync($"/api/parking-spaces/{space.Id}/availability");
        var asOwner = await owner.GetAsync($"/api/parking-spaces/{space.Id}/availability");

        Assert.Equal(HttpStatusCode.NotFound, anonymous.StatusCode);
        Assert.Equal(HttpStatusCode.OK, asOwner.StatusCode);
    }
}
