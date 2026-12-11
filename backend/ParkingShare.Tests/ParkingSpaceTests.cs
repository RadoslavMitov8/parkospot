using System.Net;
using System.Net.Http.Json;
using ParkingShare.Core.DTOs;

namespace ParkingShare.Tests;

public class ParkingSpaceTests : IClassFixture<TestWebAppFactory>
{
    private readonly TestWebAppFactory _factory;

    public ParkingSpaceTests(TestWebAppFactory factory) => _factory = factory;

    private static ParkingSpaceRequest ValidSpace(string title = "Garage near center") => new()
    {
        Title = title, Description = "Covered", Address = "1 Vitosha Blvd, Sofia",
        Latitude = 42.69, Longitude = 23.32, HourlyPrice = 2.50m
    };

    private static async Task<ParkingSpaceResponse> Create(HttpClient client, ParkingSpaceRequest? req = null)
    {
        var response = await client.PostAsJsonAsync("/api/parking-spaces", req ?? ValidSpace());
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ParkingSpaceResponse>())!;
    }

    [Fact]
    public async Task Create_AsOwner_SetsOwnerFromTokenAndIsActive()
    {
        var (owner, auth) = await TestHelpers.RegisterAndAuthorize(_factory, "owner-create@test.com", "Owner");

        var space = await Create(owner);

        Assert.Equal(auth.User.Id, space.OwnerId);
        Assert.True(space.IsActive);
        Assert.Equal(2.50m, space.HourlyPrice);
    }

    [Fact]
    public async Task Create_WithoutToken_ReturnsUnauthorized()
    {
        var response = await _factory.CreateClient().PostAsJsonAsync("/api/parking-spaces", ValidSpace());

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Create_AsDriver_ReturnsForbidden()
    {
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "driver-create@test.com", "Driver");

        var response = await driver.PostAsJsonAsync("/api/parking-spaces", ValidSpace());

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Create_WithInvalidData_ReturnsBadRequest()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "owner-invalid@test.com", "Owner");

        var badPrice = ValidSpace(); badPrice.HourlyPrice = -1;
        var badLat = ValidSpace(); badLat.Latitude = 95;
        var badLon = ValidSpace(); badLon.Longitude = -181;
        var noTitle = ValidSpace(); noTitle.Title = "";
        var tooManyDecimals = ValidSpace(); tooManyDecimals.HourlyPrice = 1.999m;

        foreach (var bad in new[] { badPrice, badLat, badLon, noTitle, tooManyDecimals })
        {
            var response = await owner.PostAsJsonAsync("/api/parking-spaces", bad);
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        }
    }

    [Fact]
    public async Task GetAll_IsPublicAndReturnsOnlyActiveSpaces()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "owner-list@test.com", "Owner");
        var active = await Create(owner, ValidSpace("Active listing"));
        var hidden = await Create(owner, ValidSpace("Hidden listing"));
        await owner.DeleteAsync($"/api/parking-spaces/{hidden.Id}");

        var list = await _factory.CreateClient()
            .GetFromJsonAsync<List<ParkingSpaceResponse>>("/api/parking-spaces");

        Assert.Contains(list!, s => s.Id == active.Id);
        Assert.DoesNotContain(list!, s => s.Id == hidden.Id);
    }

    [Fact]
    public async Task GetById_UnknownId_ReturnsNotFound()
    {
        var response = await _factory.CreateClient().GetAsync("/api/parking-spaces/999999");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task GetById_InactiveSpace_VisibleOnlyToOwner()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "owner-hidden@test.com", "Owner");
        var space = await Create(owner);
        await owner.DeleteAsync($"/api/parking-spaces/{space.Id}");

        var anonymous = await _factory.CreateClient().GetAsync($"/api/parking-spaces/{space.Id}");
        var asOwner = await owner.GetAsync($"/api/parking-spaces/{space.Id}");

        Assert.Equal(HttpStatusCode.NotFound, anonymous.StatusCode);
        Assert.Equal(HttpStatusCode.OK, asOwner.StatusCode);
    }

    [Fact]
    public async Task My_ReturnsOnlyOwnSpaces()
    {
        var (ownerA, _) = await TestHelpers.RegisterAndAuthorize(_factory, "owner-my-a@test.com", "Owner");
        var (ownerB, _) = await TestHelpers.RegisterAndAuthorize(_factory, "owner-my-b@test.com", "Owner");
        var mine = await Create(ownerA);
        var theirs = await Create(ownerB);

        var list = await ownerA.GetFromJsonAsync<List<ParkingSpaceResponse>>("/api/parking-spaces/my");

        Assert.Contains(list!, s => s.Id == mine.Id);
        Assert.DoesNotContain(list!, s => s.Id == theirs.Id);
    }

    [Fact]
    public async Task Update_AsOwner_ChangesFields()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "owner-update@test.com", "Owner");
        var space = await Create(owner);
        var change = ValidSpace("Renamed"); change.HourlyPrice = 4m;

        var response = await owner.PutAsJsonAsync($"/api/parking-spaces/{space.Id}", change);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var updated = (await response.Content.ReadFromJsonAsync<ParkingSpaceResponse>())!;
        Assert.Equal("Renamed", updated.Title);
        Assert.Equal(4m, updated.HourlyPrice);
    }

    [Fact]
    public async Task UpdateAndDelete_ByAnotherOwner_ReturnForbidden()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "owner-real@test.com", "Owner");
        var (intruder, _) = await TestHelpers.RegisterAndAuthorize(_factory, "owner-intruder@test.com", "Owner");
        var space = await Create(owner);

        var put = await intruder.PutAsJsonAsync($"/api/parking-spaces/{space.Id}", ValidSpace("Stolen"));
        var delete = await intruder.DeleteAsync($"/api/parking-spaces/{space.Id}");

        Assert.Equal(HttpStatusCode.Forbidden, put.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, delete.StatusCode);
    }

    [Fact]
    public async Task Delete_DeactivatesInsteadOfRemovingTheRecord()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "owner-delete@test.com", "Owner");
        var space = await Create(owner);

        var response = await owner.DeleteAsync($"/api/parking-spaces/{space.Id}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var mine = await owner.GetFromJsonAsync<List<ParkingSpaceResponse>>("/api/parking-spaces/my");
        Assert.False(mine!.Single(s => s.Id == space.Id).IsActive);
    }

    [Fact]
    public async Task Update_UnknownId_ReturnsNotFound()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "owner-404@test.com", "Owner");

        var response = await owner.PutAsJsonAsync("/api/parking-spaces/999999", ValidSpace());

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
