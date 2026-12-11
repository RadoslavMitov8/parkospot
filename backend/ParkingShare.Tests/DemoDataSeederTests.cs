using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ParkingShare.Core.DTOs;
using ParkingShare.Core.Entities;
using ParkingShare.Infrastructure;
using ParkingShare.Infrastructure.Services;

namespace ParkingShare.Tests;

// Each test uses its own factory (and therefore its own empty in-memory database).
public class DemoDataSeederTests
{
    [Fact]
    public async Task Seeding_IsRefused_OutsideDevelopment()
    {
        using var factory = new TestWebAppFactory();
        using var scope = factory.Services.CreateScope();

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            DemoDataSeeder.SeedAsync(scope.ServiceProvider, "Passw0rdDemo", isDevelopment: false));
    }

    [Fact]
    public async Task Seeding_CreatesLabelledDemoData_AndIsRepeatable()
    {
        using var factory = new TestWebAppFactory();
        const string password = "Passw0rdDemo";
        DemoSeedResult first, second;
        using (var scope = factory.Services.CreateScope())
            first = await DemoDataSeeder.SeedAsync(scope.ServiceProvider, password, isDevelopment: true);
        using (var scope = factory.Services.CreateScope())
            second = await DemoDataSeeder.SeedAsync(scope.ServiceProvider, password, isDevelopment: true);

        Assert.Equal(7, first.SpacesCreated);
        Assert.Equal(3, first.ReservationsCreated);
        Assert.Equal(password, first.Password);
        Assert.False(first.PasswordWasGenerated);

        // Second run adds nothing and does not touch the accounts.
        Assert.Equal(0, second.SpacesCreated);
        Assert.Equal(0, second.ReservationsCreated);
        Assert.Null(second.Password);

        using var check = factory.Services.CreateScope();
        var db = check.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var users = check.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var owner = (await users.FindByEmailAsync(DemoDataSeeder.OwnerEmail))!;
        Assert.Contains("Owner", await users.GetRolesAsync(owner));
        Assert.Contains("Driver", await users.GetRolesAsync((await users.FindByEmailAsync(DemoDataSeeder.DriverEmail))!));

        var spaces = await db.ParkingSpaces.Where(p => p.OwnerId == owner.Id).ToListAsync();
        Assert.Equal(7, spaces.Count);
        Assert.All(spaces, s => Assert.StartsWith(DemoDataSeeder.DemoNote, s.Description)); // label first: stays visible in shortened cards
        Assert.Equal(spaces.Count, spaces.Select(s => s.Title).Distinct().Count());
        Assert.True(spaces.Select(s => s.HourlyPrice).Distinct().Count() >= 5, "prices should differ");
        Assert.All(spaces, s => Assert.InRange(s.Latitude, 42.6, 42.75)); // Sofia
        Assert.All(spaces, s => Assert.InRange(s.Longitude, 23.2, 23.5));
        Assert.All(spaces, s => Assert.True(db.AvailabilitySchedules.Any(a => a.ParkingSpaceId == s.Id)));
        Assert.Equal(3, await db.Reservations.CountAsync());
    }

    [Fact]
    public async Task DemoAccounts_CanSignInAndBrowseTheDemoData()
    {
        using var factory = new TestWebAppFactory();
        using (var scope = factory.Services.CreateScope())
            await DemoDataSeeder.SeedAsync(scope.ServiceProvider, "Passw0rdDemo", isDevelopment: true);
        var client = factory.CreateClient();

        var login = await client.PostAsJsonAsync("/api/auth/login",
            new LoginRequest { Email = DemoDataSeeder.DriverEmail, Password = "Passw0rdDemo" });
        var list = await client.GetFromJsonAsync<List<ParkingSpaceResponse>>("/api/parking-spaces");

        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        Assert.True(list!.Count >= 7);
    }
}
