using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ParkingShare.Infrastructure.Services;
using ParkingShare.Core.DTOs;
using ParkingShare.Core.Enums;
using ParkingShare.Infrastructure;
using Xunit.Abstractions;

namespace ParkingShare.Tests;

/// <summary>Skips the test unless PARKINGSHARE_TEST_SQL (a SQL Server connection string) is set.</summary>
public sealed class SqlServerFactAttribute : FactAttribute
{
    public const string EnvVar = "PARKINGSHARE_TEST_SQL";

    public SqlServerFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable(EnvVar)))
            Skip = $"Real SQL Server tests are skipped. Set {EnvVar} to a connection string of a throw-away database to run them.";
    }
}

/// <summary>
/// Runs the real API against a real SQL Server database (no in-memory provider). The database named in the
/// connection string is created by applying all EF migrations and is DELETED when the tests finish,
/// so point it at a throw-away database, never at the development one.
/// </summary>
public class RealSqlWebAppFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private static string? ConnectionString => Environment.GetEnvironmentVariable(SqlServerFactAttribute.EnvVar);

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("ConnectionStrings:DefaultConnection", ConnectionString ?? "Server=unused");
        builder.UseSetting("Jwt:Key", "unit-test-only-signing-key-0123456789-abcdef");
    }

    public async Task InitializeAsync()
    {
        if (string.IsNullOrWhiteSpace(ConnectionString)) return;
        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await db.Database.EnsureDeletedAsync();
        await db.Database.MigrateAsync();
        await RoleSeeder.SeedAsync(scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>());
    }

    async Task IAsyncLifetime.DisposeAsync()
    {
        if (string.IsNullOrWhiteSpace(ConnectionString)) return;
        using var scope = Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Database.EnsureDeletedAsync();
    }
}

public class RealSqlServerTests : IClassFixture<RealSqlWebAppFactory>
{
    private readonly RealSqlWebAppFactory _factory;
    private readonly ITestOutputHelper _output;

    public RealSqlServerTests(RealSqlWebAppFactory factory, ITestOutputHelper output)
    {
        _factory = factory;
        _output = output;
    }

    private static DateTime Future(int daysAhead, int hour, int minute = 0)
        => DateTime.UtcNow.Date.AddDays(daysAhead).AddHours(hour).AddMinutes(minute);

    private static object Body(int spaceId, DateTime start, DateTime end)
        => new { parkingSpaceId = spaceId, startTime = start.ToString("O"), endTime = end.ToString("O") };

    private async Task<ParkingSpaceResponse> SpaceWithAllDayAvailability(HttpClient owner)
    {
        var space = await TestHelpers.CreateSpace(owner, 4.00m);
        foreach (var day in Enum.GetNames<DayOfWeek>())
            (await owner.PostAsJsonAsync($"/api/parking-spaces/{space.Id}/availability",
                new { dayOfWeek = day, startTime = "00:00", endTime = "24:00" })).EnsureSuccessStatusCode();
        return space;
    }

    [SqlServerFact]
    public async Task FullWorkflow_WorksAgainstRealSqlServer()
    {
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "sql-owner@test.com", "Owner");
        var (driver, _) = await TestHelpers.RegisterAndAuthorize(_factory, "sql-driver@test.com", "Driver");
        var space = await SpaceWithAllDayAvailability(owner);

        var availability = await _factory.CreateClient()
            .GetFromJsonAsync<AvailabilityResponse>($"/api/parking-spaces/{space.Id}/availability");
        Assert.Equal(7, availability!.Periods.Count);
        Assert.All(availability.Periods, p => Assert.Equal("24:00", p.EndTime)); // survives the SQL "time" column

        var quote = await (await driver.PostAsJsonAsync("/api/reservations/quote", Body(space.Id, Future(20, 9), Future(20, 11, 30))))
            .Content.ReadFromJsonAsync<ReservationQuoteResponse>();
        Assert.True(quote!.Available);
        Assert.Equal(10.00m, quote.TotalPrice);

        var created = await driver.PostAsJsonAsync("/api/reservations", Body(space.Id, Future(20, 9), Future(20, 11, 30)));
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var reservation = (await created.Content.ReadFromJsonAsync<ReservationResponse>())!;
        Assert.Equal(10.00m, reservation.TotalPrice);

        Assert.Equal(HttpStatusCode.Conflict,
            (await driver.PostAsJsonAsync("/api/reservations", Body(space.Id, Future(20, 10), Future(20, 12)))).StatusCode);
        Assert.Equal(HttpStatusCode.Created,
            (await driver.PostAsJsonAsync("/api/reservations", Body(space.Id, Future(20, 11, 30), Future(20, 13)))).StatusCode);

        Assert.Equal(HttpStatusCode.Conflict, (await owner.DeleteAsync($"/api/parking-spaces/{space.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await driver.PostAsync($"/api/reservations/{reservation.Id}/cancel", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Created,
            (await driver.PostAsJsonAsync("/api/reservations", Body(space.Id, Future(20, 10), Future(20, 11)))).StatusCode);

        var ownerList = await owner.GetFromJsonAsync<List<ReservationResponse>>("/api/reservations/owner");
        Assert.Equal(3, ownerList!.Count);
    }

    [SqlServerFact]
    public async Task ConcurrentRegistrations_AllSucceed_WithTheirRole()
    {
        // Regression test: simultaneous sign-ups used to race when creating the role row.
        var gate = new TaskCompletionSource();
        var tasks = Enumerable.Range(0, 15).Select(async i =>
        {
            await gate.Task;
            var response = await _factory.CreateClient().PostAsJsonAsync("/api/auth/register",
                TestHelpers.NewUser($"sql-reg{i}@test.com", i % 2 == 0 ? "Driver" : "Owner"));
            var auth = response.StatusCode == HttpStatusCode.Created ? await response.Content.ReadFromJsonAsync<AuthResponse>() : null;
            return (response.StatusCode, auth);
        }).ToList();
        gate.SetResult();
        var results = await Task.WhenAll(tasks);

        Assert.All(results, r => Assert.Equal(HttpStatusCode.Created, r.StatusCode));
        Assert.All(results, r => Assert.Single(r.auth!.User.Roles));
    }

    [SqlServerFact]
    public async Task ConcurrentIdenticalRequests_OnlyOneReservationSucceeds()
    {
        const int competitors = 12;
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "sql-conc-owner@test.com", "Owner");
        var space = await SpaceWithAllDayAvailability(owner);
        var drivers = new List<HttpClient>();
        for (var i = 0; i < competitors; i++)
            drivers.Add((await TestHelpers.RegisterAndAuthorize(_factory, $"sql-conc-driver{i}@test.com", "Driver")).Client);

        var start = Future(25, 10);
        var end = Future(25, 12);
        var gate = new TaskCompletionSource();
        var tasks = drivers.Select(async client =>
        {
            await gate.Task; // everybody waits here, then all fire at the same moment
            return (await client.PostAsJsonAsync("/api/reservations", Body(space.Id, start, end))).StatusCode;
        }).ToList();
        gate.SetResult();
        var results = await Task.WhenAll(tasks);

        _output.WriteLine($"Created: {results.Count(r => r == HttpStatusCode.Created)}, " +
                          $"Conflict: {results.Count(r => r == HttpStatusCode.Conflict)}, other: {results.Count(r => r != HttpStatusCode.Created && r != HttpStatusCode.Conflict)}");
        Assert.Equal(1, results.Count(r => r == HttpStatusCode.Created));
        Assert.Equal(competitors - 1, results.Count(r => r == HttpStatusCode.Conflict));

        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var rows = await db.Reservations.Where(r => r.ParkingSpaceId == space.Id).ToListAsync();
        Assert.Single(rows);
    }

    [SqlServerFact]
    public async Task ConcurrentPartiallyOverlappingRequests_NeverProduceConflictingReservations()
    {
        const int competitors = 30;
        var (owner, _) = await TestHelpers.RegisterAndAuthorize(_factory, "sql-mix-owner@test.com", "Owner");
        var space = await SpaceWithAllDayAvailability(owner);
        var drivers = new List<HttpClient>();
        for (var i = 0; i < competitors; i++)
            drivers.Add((await TestHelpers.RegisterAndAuthorize(_factory, $"sql-mix-driver{i}@test.com", "Driver")).Client);

        // 30 requests starting every 30 minutes within one day, each lasting 1-3 hours: many overlap, some do not.
        var random = new Random(12345);
        var windows = Enumerable.Range(0, competitors)
            .Select(i => (Start: Future(30, 0).AddMinutes(30 * random.Next(0, 40)), Hours: random.Next(1, 4)))
            .ToList();

        var gate = new TaskCompletionSource();
        var tasks = drivers.Select((client, i) => Task.Run(async () =>
        {
            await gate.Task;
            var w = windows[i];
            return (await client.PostAsJsonAsync("/api/reservations", Body(space.Id, w.Start, w.Start.AddHours(w.Hours)))).StatusCode;
        })).ToList();
        gate.SetResult();
        var results = await Task.WhenAll(tasks);

        var created = results.Count(r => r == HttpStatusCode.Created);
        _output.WriteLine($"Created: {created}, Conflict: {results.Count(r => r == HttpStatusCode.Conflict)}");
        Assert.All(results, r => Assert.True(r is HttpStatusCode.Created or HttpStatusCode.Conflict, $"Unexpected status {r}"));

        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var rows = await db.Reservations
            .Where(r => r.ParkingSpaceId == space.Id && r.Status == ReservationStatus.Confirmed)
            .OrderBy(r => r.StartTime).ToListAsync();

        Assert.Equal(created, rows.Count);
        for (var i = 0; i < rows.Count; i++)
            for (var j = i + 1; j < rows.Count; j++)
                Assert.False(rows[i].StartTime < rows[j].EndTime && rows[i].EndTime > rows[j].StartTime,
                    $"Reservations {rows[i].Id} and {rows[j].Id} overlap");
    }
}
