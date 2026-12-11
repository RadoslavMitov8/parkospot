using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ParkingShare.Core.Constants;
using ParkingShare.Core.DTOs;
using ParkingShare.Core.Entities;
using ParkingShare.Core.Interfaces;
using ParkingShare.Core.Rules;

namespace ParkingShare.Infrastructure.Services;

public record DemoSeedResult(
    string OwnerEmail,
    string DriverEmail,
    string? Password,
    bool PasswordWasGenerated,
    int SpacesCreated,
    int ReservationsCreated);

/// <summary>
/// Fills a DEVELOPMENT database with a small, clearly labelled demonstration data set for the school
/// presentation: one demo Owner, one demo Driver, 7 parking spaces in Sofia with weekly availability and 3 reservations.
///
/// It is run by hand (dotnet run --project ParkingShare.API -- --seed-demo), never at normal startup, and it
/// refuses to run outside the Development environment. It is repeatable: existing demo records are skipped.
/// Everything goes through the normal services, so the demo data obeys the same rules as real data.
/// All records are labelled as demonstration data and are not real commercial listings.
/// </summary>
public static class DemoDataSeeder
{
    public const string OwnerEmail = "demo.owner@parkingshare.example";
    public const string DriverEmail = "demo.driver@parkingshare.example";
    public const string DemoNote = "Демонстрационни данни";

    // The label comes first so it stays visible when a list card shortens the description.
    private static string DescriptionOf(DemoSpace demo) => $"{DemoNote}: {demo.Description}";

    private record Window(string From, string To, DayOfWeek[] Days);

    private record DemoSpace(string Title, string Address, string Description, double Lat, double Lon, decimal Price, Window[] Windows);

    private static readonly DayOfWeek[] Weekdays =
        { DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday, DayOfWeek.Friday };
    private static readonly DayOfWeek[] Weekend = { DayOfWeek.Saturday, DayOfWeek.Sunday };
    private static readonly DayOfWeek[] EveryDay = Enum.GetValues<DayOfWeek>();

    private static readonly DemoSpace[] Spaces =
    {
        new("Гараж в центъра, бул. Витоша", "бул. „Витоша“ 45, София", "Подземен гараж в близост до пешеходната зона. Лесен достъп, видеонаблюдение. Подходящ за лек автомобил.",
            42.6926, 23.3178, 3.50m, new[] { new Window("07:00", "21:00", Weekdays), new Window("09:00", "15:00", new[] { DayOfWeek.Saturday }) }),
        new("Паркомясто до НДК", "пл. „България“ 1, София", "Открито паркомясто на две минути пеша от НДК и парк „Заимов“. Удобно за събития и срещи в центъра.",
            42.6853, 23.3190, 3.00m, new[] { new Window("06:00", "23:00", EveryDay) }),
        new("Паркомясто в Лозенец", "бул. „Черни връх“ 51, София", "Мястото е във вътрешен двор, подходящо за работен ден. Тиха улица, близо до Южен парк и метростанция.",
            42.6728, 23.3189, 2.50m, new[] { new Window("08:00", "19:00", Weekdays) }),
        new("Гараж в Студентски град", "ул. „Акад. Борис Стефанов“, София", "Покрит гараж с денонощен достъп. Подходящ за студенти и дългосрочно паркиране при ниска цена.",
            42.6500, 23.3380, 1.50m, new[] { new Window("00:00", "24:00", EveryDay) }),
        new("Паркомясто край Южен парк", "бул. „Св. Наум“ 12, София", "Просторно място в жилищна сграда, на 5 минути от Южен парк. Подходящо и за по-голям автомобил.",
            42.6735, 23.3050, 2.00m, new[] { new Window("07:00", "22:00", EveryDay) }),
        new("Паркомясто в Младост 1", "ж.к. Младост 1, София", "Мястото е свободно вечер в делнични дни и през целия уикенд. Подходящо за живеещи наблизо и за гости.",
            42.6560, 23.3790, 1.80m, new[] { new Window("17:00", "24:00", Weekdays), new Window("00:00", "24:00", Weekend) }),
        new("Гараж близо до Летище София", "бул. „Христофор Колумб“ 55, София", "Охраняем гараж за пътуващи със самолет. Достъпен денонощно, ниска цена за няколко дни паркиране.",
            42.6967, 23.4114, 5.00m, new[] { new Window("00:00", "24:00", EveryDay) }),
    };

    /// <param name="password">Password for both demo accounts. If null, a random one is generated (and returned).</param>
    public static async Task<DemoSeedResult> SeedAsync(IServiceProvider services, string? password, bool isDevelopment)
    {
        if (!isDevelopment)
            throw new InvalidOperationException("Demo data can only be seeded in the Development environment.");

        var users = services.GetRequiredService<UserManager<ApplicationUser>>();
        var auth = services.GetRequiredService<IAuthService>();
        var spacesService = services.GetRequiredService<IParkingSpaceService>();
        var availability = services.GetRequiredService<IAvailabilityService>();
        var reservations = services.GetRequiredService<IReservationService>();
        var db = services.GetRequiredService<ApplicationDbContext>();

        await RoleSeeder.SeedAsync(services.GetRequiredService<RoleManager<IdentityRole>>());

        var generated = string.IsNullOrWhiteSpace(password);
        var accountPassword = generated ? GeneratePassword() : password!;
        var passwordUsed = false;

        async Task<ApplicationUser> EnsureUser(string email, string first, string last, string role)
        {
            var existing = await users.FindByEmailAsync(email);
            if (existing is not null) return existing;
            await auth.RegisterAsync(new RegisterRequest
            {
                Email = email, Password = accountPassword, FirstName = first, LastName = last, Role = role
            });
            passwordUsed = true;
            return (await users.FindByEmailAsync(email))!;
        }

        var owner = await EnsureUser(OwnerEmail, "Демо", "Собственик", Roles.Owner);
        var driver = await EnsureUser(DriverEmail, "Демо", "Шофьор", Roles.Driver);

        var spacesCreated = 0;
        var created = new List<ParkingSpaceResponse>();
        foreach (var demo in Spaces)
        {
            var existing = await db.ParkingSpaces
                .FirstOrDefaultAsync(p => p.OwnerId == owner.Id && p.Title == demo.Title);
            if (existing is not null)
            {
                // Keep earlier seeded records in the current label format.
                if (existing.Description != DescriptionOf(demo))
                {
                    existing.Description = DescriptionOf(demo);
                    await db.SaveChangesAsync();
                }
                continue;
            }

            var space = await spacesService.CreateAsync(owner.Id, new ParkingSpaceRequest
            {
                Title = demo.Title,
                Address = demo.Address,
                Description = DescriptionOf(demo),
                Latitude = demo.Lat,
                Longitude = demo.Lon,
                HourlyPrice = demo.Price
            });
            foreach (var window in demo.Windows)
                foreach (var day in window.Days)
                    await availability.CreateAsync(space.Id, owner.Id, false, new AvailabilityPeriodRequest
                    {
                        DayOfWeek = day, StartTime = window.From, EndTime = window.To
                    });
            created.Add(space);
            spacesCreated++;
        }

        // A few future reservations on spaces that are open every day, made through the normal reservation rules.
        var reservationsCreated = 0;
        if (!await db.Reservations.AnyAsync(r => r.DriverId == driver.Id))
        {
            var bookable = new[] { "Паркомясто до НДК", "Гараж в Студентски град", "Паркомясто край Южен парк" };
            var daysAhead = new[] { 2, 4, 6 };
            for (var i = 0; i < bookable.Length; i++)
            {
                var title = bookable[i];
                var space = await db.ParkingSpaces.AsNoTracking()
                    .FirstOrDefaultAsync(p => p.OwnerId == owner.Id && p.Title == title);
                if (space is null) continue;

                // 10:00-12:00 Sofia time, converted to UTC.
                var day = DateTime.UtcNow.Date.AddDays(daysAhead[i]);
                var local = new DateTime(day.Year, day.Month, day.Day, 10, 0, 0, DateTimeKind.Unspecified);
                var startUtc = TimeZoneInfo.ConvertTimeToUtc(local, ReservationPolicy.TimeZone);
                await reservations.CreateAsync(driver.Id, new ReservationRequest
                {
                    ParkingSpaceId = space.Id,
                    StartTime = new DateTimeOffset(startUtc, TimeSpan.Zero),
                    EndTime = new DateTimeOffset(startUtc.AddHours(2), TimeSpan.Zero)
                });
                reservationsCreated++;
            }
        }

        return new DemoSeedResult(OwnerEmail, DriverEmail, passwordUsed ? accountPassword : null, generated && passwordUsed,
            spacesCreated, reservationsCreated);
    }

    // Random but always valid for the password rules (upper, lower, digit, 14 characters).
    private static string GeneratePassword()
    {
        const string letters = "abcdefghjkmnpqrstuvwxyz";
        const string upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
        const string digits = "23456789";
        var chars = new List<char>
        {
            upper[Random.Shared.Next(upper.Length)], letters[Random.Shared.Next(letters.Length)], digits[Random.Shared.Next(digits.Length)]
        };
        var all = letters + upper + digits;
        while (chars.Count < 14) chars.Add(all[System.Security.Cryptography.RandomNumberGenerator.GetInt32(all.Length)]);
        return new string(chars.OrderBy(_ => Random.Shared.Next()).ToArray());
    }
}
