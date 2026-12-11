using Microsoft.AspNetCore.Identity;
using ParkingShare.Core.Constants;

namespace ParkingShare.Infrastructure.Services;

/// <summary>
/// Creates the Driver, Owner and Admin roles if they do not exist. Runs at startup so that concurrent first
/// registrations never race to create the same role (that caused a unique-index error).
/// </summary>
public static class RoleSeeder
{
    public static async Task SeedAsync(RoleManager<IdentityRole> roles)
    {
        foreach (var role in new[] { Roles.Driver, Roles.Owner, Roles.Admin })
        {
            if (!await roles.RoleExistsAsync(role))
                await roles.CreateAsync(new IdentityRole(role));
        }
    }
}
