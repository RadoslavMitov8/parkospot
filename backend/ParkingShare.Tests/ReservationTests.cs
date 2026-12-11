using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using ParkingShare.Core.DTOs;
using ParkingShare.Core.Entities;
using ParkingShare.Core.Enums;
using ParkingShare.Core.Rules;
using ParkingShare.Infrastructure;

namespace ParkingShare.Tests;

public class ReservationTests : IClassFixture<TestWebAppFactory>
{
    private readonly TestWebAppFactory _factory;

    public ReservationTests(TestWebAppFactory factory) => _factory = factory;

    // A UTC instant `daysAhead` days from today at hh:mm UTC. All-day availability makes the zone irrelevant.
    private static DateTime Future(int daysAhead, int hour, int minute = 0)
        => DateTime.UtcNow.Date.AddDays(daysAhead).AddHours(hour).AddMinutes(minute);

    private static object Body(int spaceId, DateTime start, DateTime end)
        => new { parkingSpaceId = spaceId, startTime = start.ToString("O"), endTime = end.ToString("O") };

    private static string[] AllDays => Enum.GetNames<DayOfWeek>();

    private async Task<(HttpClient Owner, ParkingSpaceResponse Space)> SpaceWithAllDayAvailability(
        string ownerEmail, decimal price = 4.00m)
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, ownerEmail, "Owner");
        var space = await TestHelpers.CreateSpace(owner, price);
        foreach (var day in AllDays)
        {
            var r = await owner.PostAsJsonAsync($"/api/parking-spaces/{space.Id}/availability",
                new { dayOfWeek = day, startTime = "00:00", endTime = "24:00" });
            r.EnsureSuccessStatusCode();
        }
        return (owner, space);
    }

    private static Task<HttpResponseMessage> Reserve(HttpClient driver, int spaceId, DateTime start, DateTime end)
        => driver.PostAsJsonAsync("/api/reservations", Body(spaceId, start, end));

    private static async Task<ReservationResponse> ReadReservation(HttpResponseMessage response)
        => (await response.Content.ReadFromJsonAsync<ReservationResponse>())!;

    [Fact]
    public async Task Create_Succeeds_WithServerCalculatedPrice_AndStoresUtc()
    {
        var (_, space) = await SpaceWithAllDayAvailability("res-owner1@test.com", price: 4.00m);
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver1@test.com", "Driver");

        var response = await Reserve(driver, space.Id, Future(10, 10), Future(10, 12, 30));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var reservation = await ReadReservation(response);
        Assert.Equal(10.00m, reservation.TotalPrice); // 4.00 x 2.5 h
        Assert.Equal("Confirmed", reservation.Status);
        Assert.Equal(Future(10, 10), reservation.StartTime);
        Assert.Equal(DateTimeKind.Utc, reservation.StartTime.Kind);
        Assert.Equal("Test U.", reservation.DriverName);
    }

    [Fact]
    public async Task Create_IgnoresPriceAndDriverSuppliedByTheClient()
    {
        var (_, space) = await SpaceWithAllDayAvailability("res-owner2@test.com", price: 3.00m);
        var (driver, auth) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver2@test.com", "Driver");
        var (otherDriver, otherAuth) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver2b@test.com", "Driver");

        var response = await driver.PostAsJsonAsync("/api/reservations", new
        {
            parkingSpaceId = space.Id,
            startTime = Future(11, 10).ToString("O"),
            endTime = Future(11, 12).ToString("O"),
            totalPrice = 0.01m,
            driverId = otherAuth.User.Id,
            status = "Completed"
        });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var reservation = await ReadReservation(response);
        Assert.Equal(6.00m, reservation.TotalPrice);
        Assert.Equal("Confirmed", reservation.Status);
        var mine = await driver.GetFromJsonAsync<List<ReservationResponse>>("/api/reservations/my");
        Assert.Contains(mine!, r => r.Id == reservation.Id);
        var theirs = await otherDriver.GetFromJsonAsync<List<ReservationResponse>>("/api/reservations/my");
        Assert.Empty(theirs!);
        Assert.NotEqual(auth.User.Id, otherAuth.User.Id);
    }

    [Fact]
    public async Task Quote_ReturnsPriceAndAvailability_WithoutCreatingAReservation()
    {
        var (_, space) = await SpaceWithAllDayAvailability("res-owner3@test.com", price: 4.00m);
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver3@test.com", "Driver");

        // Public endpoint: no token needed.
        var response = await _factory.CreateClient().PostAsJsonAsync("/api/reservations/quote",
            Body(space.Id, Future(12, 9), Future(12, 11, 30)));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var quote = (await response.Content.ReadFromJsonAsync<ReservationQuoteResponse>())!;
        Assert.True(quote.Available);
        Assert.Null(quote.Reason);
        Assert.Equal(10.00m, quote.TotalPrice);
        Assert.Equal(150, quote.DurationMinutes);
        Assert.Empty((await driver.GetFromJsonAsync<List<ReservationResponse>>("/api/reservations/my"))!);
    }

    [Fact]
    public async Task CheckAvailability_ReportsOverlapAfterABooking()
    {
        var (_, space) = await SpaceWithAllDayAvailability("res-owner4@test.com");
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver4@test.com", "Driver");
        await Reserve(driver, space.Id, Future(13, 10), Future(13, 12));

        var check = await (await _factory.CreateClient().PostAsJsonAsync("/api/reservations/check-availability",
            Body(space.Id, Future(13, 11), Future(13, 13)))).Content.ReadFromJsonAsync<ReservationQuoteResponse>();

        Assert.False(check!.Available);
        Assert.Equal("Overlap", check.Reason);
    }

    [Fact]
    public async Task Create_OutsideAvailableHours_IsRejected()
    {
        // Only Monday 08:00-12:00 Sofia time.
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-owner5@test.com", "Owner");
        var space = await TestHelpers.CreateSpace(owner);
        await owner.PostAsJsonAsync($"/api/parking-spaces/{space.Id}/availability",
            new { dayOfWeek = "Monday", startTime = "08:00", endTime = "12:00" });
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver5@test.com", "Driver");

        var day = DateTime.UtcNow.Date.AddDays(14);
        while (day.DayOfWeek != DayOfWeek.Monday) day = day.AddDays(1);
        DateTime SofiaUtc(int hour) => TimeZoneInfo.ConvertTimeToUtc(
            new DateTime(day.Year, day.Month, day.Day, hour, 0, 0, DateTimeKind.Unspecified), ReservationPolicy.TimeZone);

        var inside = await Reserve(driver, space.Id, SofiaUtc(9), SofiaUtc(11));
        var tooLate = await Reserve(driver, space.Id, SofiaUtc(11), SofiaUtc(13));
        var tuesday = await Reserve(driver, space.Id, SofiaUtc(9).AddDays(1), SofiaUtc(11).AddDays(1));

        Assert.Equal(HttpStatusCode.Created, inside.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, tooLate.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, tuesday.StatusCode);
        Assert.Contains("OutsideAvailability", await tooLate.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Create_WithoutAnyAvailability_IsRejected()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-owner6@test.com", "Owner");
        var space = await TestHelpers.CreateSpace(owner);
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver6@test.com", "Driver");

        var response = await Reserve(driver, space.Id, Future(10, 10), Future(10, 12));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Fact]
    public async Task Create_InThePast_IsRejected()
    {
        var (_, space) = await SpaceWithAllDayAvailability("res-owner7@test.com");
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver7@test.com", "Driver");

        var response = await Reserve(driver, space.Id, Future(-2, 10), Future(-2, 12));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("InPast", await response.Content.ReadAsStringAsync());
    }

    [Theory]
    [InlineData(12, 10)]   // end before start
    [InlineData(10, 10)]   // zero length
    public async Task Create_WithEndNotAfterStart_IsRejected(int startHour, int endHour)
    {
        var (_, space) = await SpaceWithAllDayAvailability($"res-owner8-{startHour}-{endHour}@test.com");
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, $"res-driver8-{startHour}-{endHour}@test.com", "Driver");

        var response = await Reserve(driver, space.Id, Future(10, startHour), Future(10, endHour));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Create_TooShortOrTooLong_IsRejected()
    {
        var (_, space) = await SpaceWithAllDayAvailability("res-owner9@test.com");
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver9@test.com", "Driver");

        var tooShort = await Reserve(driver, space.Id, Future(10, 10), Future(10, 10, 15));
        var tooLong = await Reserve(driver, space.Id, Future(10, 10), Future(18, 10));

        Assert.Equal(HttpStatusCode.BadRequest, tooShort.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
    }

    [Fact]
    public async Task Create_TimestampWithoutOffset_IsRejected_AndOffsetIsConvertedToUtc()
    {
        var (_, space) = await SpaceWithAllDayAvailability("res-owner10@test.com");
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver10@test.com", "Driver");
        var day = DateTime.UtcNow.Date.AddDays(10);

        var ambiguous = await driver.PostAsJsonAsync("/api/reservations", new
        {
            parkingSpaceId = space.Id,
            startTime = day.AddHours(10).ToString("yyyy-MM-ddTHH:mm:ss"),
            endTime = day.AddHours(12).ToString("yyyy-MM-ddTHH:mm:ss")
        });
        var withOffset = await driver.PostAsJsonAsync("/api/reservations", new
        {
            parkingSpaceId = space.Id,
            startTime = day.AddHours(13).ToString("yyyy-MM-ddTHH:mm:ss") + "+03:00", // 10:00 UTC
            endTime = day.AddHours(15).ToString("yyyy-MM-ddTHH:mm:ss") + "+03:00"
        });

        Assert.Equal(HttpStatusCode.BadRequest, ambiguous.StatusCode);
        Assert.Equal(HttpStatusCode.Created, withOffset.StatusCode);
        Assert.Equal(day.AddHours(10), (await ReadReservation(withOffset)).StartTime);
    }

    [Fact]
    public async Task Overlap_IsRejected_ButBackToBackReservationsAreAllowed()
    {
        var (_, space) = await SpaceWithAllDayAvailability("res-owner11@test.com");
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver11@test.com", "Driver");
        var (other, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver11b@test.com", "Driver");
        Assert.Equal(HttpStatusCode.Created, (await Reserve(driver, space.Id, Future(10, 10), Future(10, 12))).StatusCode);

        var partial = await Reserve(other, space.Id, Future(10, 11), Future(10, 13));
        var inside = await Reserve(other, space.Id, Future(10, 10, 30), Future(10, 11, 30));
        var enclosing = await Reserve(other, space.Id, Future(10, 9), Future(10, 14));
        var exactSame = await Reserve(other, space.Id, Future(10, 10), Future(10, 12));
        var after = await Reserve(other, space.Id, Future(10, 12), Future(10, 14));   // 12:00 touches 12:00
        var before = await Reserve(other, space.Id, Future(10, 8), Future(10, 10));   // ends exactly at 10:00

        Assert.Equal(HttpStatusCode.Conflict, partial.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, inside.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, enclosing.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, exactSame.StatusCode);
        Assert.Equal(HttpStatusCode.Created, after.StatusCode);
        Assert.Equal(HttpStatusCode.Created, before.StatusCode);
    }

    [Fact]
    public async Task Create_ForInactiveOrUnknownSpace_IsRejected()
    {
        var (owner, space) = await SpaceWithAllDayAvailability("res-owner12@test.com");
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver12@test.com", "Driver");
        await owner.DeleteAsync($"/api/parking-spaces/{space.Id}");

        var inactive = await Reserve(driver, space.Id, Future(10, 10), Future(10, 12));
        var unknown = await Reserve(driver, 999999, Future(10, 10), Future(10, 12));

        Assert.Equal(HttpStatusCode.Conflict, inactive.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
    }

    [Fact]
    public async Task Create_WithoutTokenOrForOwnSpace_IsRejected()
    {
        var (owner, space) = await SpaceWithAllDayAvailability("res-owner13@test.com");

        var anonymous = await _factory.CreateClient().PostAsJsonAsync("/api/reservations", Body(space.Id, Future(10, 10), Future(10, 12)));
        var ownSpace = await Reserve(owner, space.Id, Future(10, 10), Future(10, 12));

        Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, ownSpace.StatusCode);
    }

    [Fact]
    public async Task Cancel_KeepsTheRecord_AndFreesTheTimeSlot()
    {
        var (_, space) = await SpaceWithAllDayAvailability("res-owner14@test.com");
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver14@test.com", "Driver");
        var (other, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver14b@test.com", "Driver");
        var reservation = await ReadReservation(await Reserve(driver, space.Id, Future(10, 10), Future(10, 12)));
        Assert.Equal(HttpStatusCode.Conflict, (await Reserve(other, space.Id, Future(10, 10), Future(10, 12))).StatusCode);

        var cancel = await driver.PostAsync($"/api/reservations/{reservation.Id}/cancel", null);

        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);
        var cancelled = await ReadReservation(cancel);
        Assert.Equal("Cancelled", cancelled.Status);
        Assert.NotNull(cancelled.CancelledAt);
        // Still stored for history...
        var mine = await driver.GetFromJsonAsync<List<ReservationResponse>>("/api/reservations/my");
        Assert.Equal("Cancelled", mine!.Single(r => r.Id == reservation.Id).Status);
        // ...but no longer blocks the slot.
        Assert.Equal(HttpStatusCode.Created, (await Reserve(other, space.Id, Future(10, 10), Future(10, 12))).StatusCode);
    }

    [Fact]
    public async Task Cancel_Twice_OrByStranger_OrStartedReservation_IsRejected()
    {
        var (_, space) = await SpaceWithAllDayAvailability("res-owner15@test.com");
        var (driver, auth) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver15@test.com", "Driver");
        var (stranger, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-stranger15@test.com", "Driver");
        var reservation = await ReadReservation(await Reserve(driver, space.Id, Future(10, 10), Future(10, 12)));

        Assert.Equal(HttpStatusCode.Forbidden, (await stranger.PostAsync($"/api/reservations/{reservation.Id}/cancel", null)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await driver.PostAsync($"/api/reservations/{reservation.Id}/cancel", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await driver.PostAsync($"/api/reservations/{reservation.Id}/cancel", null)).StatusCode);

        // A reservation that has already started (inserted directly, since the API refuses past bookings).
        int startedId;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var started = new Reservation
            {
                ParkingSpaceId = space.Id, DriverId = auth.User.Id, TotalPrice = 8m, Status = ReservationStatus.Confirmed,
                StartTime = DateTime.UtcNow.AddHours(-1), EndTime = DateTime.UtcNow.AddHours(1)
            };
            db.Reservations.Add(started);
            await db.SaveChangesAsync();
            startedId = started.Id;
        }
        Assert.Equal(HttpStatusCode.Conflict, (await driver.PostAsync($"/api/reservations/{startedId}/cancel", null)).StatusCode);
    }

    [Fact]
    public async Task ReservationDetails_AreVisibleOnlyToDriverOwnerAndAdminRoleHolders()
    {
        var (owner, space) = await SpaceWithAllDayAvailability("res-owner16@test.com");
        var (otherOwner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-owner16b@test.com", "Owner");
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver16@test.com", "Driver");
        var (stranger, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-stranger16@test.com", "Driver");
        var reservation = await ReadReservation(await Reserve(driver, space.Id, Future(10, 10), Future(10, 12)));
        var url = $"/api/reservations/{reservation.Id}";

        Assert.Equal(HttpStatusCode.OK, (await driver.GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await owner.GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await stranger.GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await otherOwner.GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.CreateClient().GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await driver.GetAsync("/api/reservations/999999")).StatusCode);
    }

    [Fact]
    public async Task OwnerEndpoint_ListsOnlyReservationsOfOwnSpaces_AndHidesDriverContactData()
    {
        var (owner, space) = await SpaceWithAllDayAvailability("res-owner17@test.com");
        var (otherOwner, otherSpace) = await SpaceWithAllDayAvailability("res-owner17b@test.com");
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver17@test.com", "Driver");
        var mine = await ReadReservation(await Reserve(driver, space.Id, Future(10, 10), Future(10, 12)));
        var theirs = await ReadReservation(await Reserve(driver, otherSpace.Id, Future(10, 10), Future(10, 12)));

        var response = await owner.GetAsync("/api/reservations/owner");
        var raw = await response.Content.ReadAsStringAsync();
        var list = await response.Content.ReadFromJsonAsync<List<ReservationResponse>>();

        Assert.Contains(list!, r => r.Id == mine.Id);
        Assert.DoesNotContain(list!, r => r.Id == theirs.Id);
        Assert.DoesNotContain("res-driver17@test.com", raw);          // no email
        Assert.DoesNotContain("driverId", raw, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(HttpStatusCode.Forbidden, (await driver.GetAsync("/api/reservations/owner")).StatusCode);
        Assert.Contains((await otherOwner.GetFromJsonAsync<List<ReservationResponse>>("/api/reservations/owner"))!, r => r.Id == theirs.Id);
    }

    [Fact]
    public async Task Reservation_KeepsItsPrice_WhenTheSpacePriceChangesLater()
    {
        var (owner, space) = await SpaceWithAllDayAvailability("res-owner18@test.com", price: 4.00m);
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver18@test.com", "Driver");
        var reservation = await ReadReservation(await Reserve(driver, space.Id, Future(10, 10), Future(10, 12)));

        var update = await owner.PutAsJsonAsync($"/api/parking-spaces/{space.Id}", new ParkingSpaceRequest
        {
            Title = "Test space", Address = "1 Test St, Sofia", Latitude = 42.69, Longitude = 23.32, HourlyPrice = 10.00m
        });
        update.EnsureSuccessStatusCode();

        var after = await ReadReservation(await driver.GetAsync($"/api/reservations/{reservation.Id}"));
        Assert.Equal(8.00m, after.TotalPrice);
        var newQuote = await (await driver.PostAsJsonAsync("/api/reservations/quote", Body(space.Id, Future(11, 10), Future(11, 12))))
            .Content.ReadFromJsonAsync<ReservationQuoteResponse>();
        Assert.Equal(20.00m, newQuote!.TotalPrice);
    }

    [Fact]
    public async Task Deactivation_AndAvailabilityChanges_AreRefused_WhileFutureReservationsExist()
    {
        var (owner, space) = await SpaceWithAllDayAvailability("res-owner19@test.com");
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "res-driver19@test.com", "Driver");
        var start = Future(10, 10);
        var reservation = await ReadReservation(await Reserve(driver, space.Id, start, Future(10, 12)));
        var url = $"/api/parking-spaces/{space.Id}/availability";
        var availability = (await owner.GetFromJsonAsync<AvailabilityResponse>(url))!;
        var bookedWeekday = TimeZoneInfo.ConvertTimeFromUtc(start, ReservationPolicy.TimeZone).DayOfWeek;
        var covering = availability.Periods.Single(p => p.DayOfWeek == bookedWeekday);

        // Removing or shrinking the window that covers the booking, or deactivating the space, is refused.
        Assert.Equal(HttpStatusCode.Conflict, (await owner.DeleteAsync($"{url}/{covering.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await owner.PutAsJsonAsync($"{url}/{covering.Id}",
            new { dayOfWeek = bookedWeekday.ToString(), startTime = "00:00", endTime = "03:00" })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await owner.DeleteAsync($"/api/parking-spaces/{space.Id}")).StatusCode);

        // After cancelling, the same operations are allowed.
        await driver.PostAsync($"/api/reservations/{reservation.Id}/cancel", null);
        Assert.Equal(HttpStatusCode.NoContent, (await owner.DeleteAsync($"{url}/{covering.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await owner.DeleteAsync($"/api/parking-spaces/{space.Id}")).StatusCode);
    }
}
