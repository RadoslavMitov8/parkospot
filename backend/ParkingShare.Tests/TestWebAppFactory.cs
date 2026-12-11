using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ParkingShare.Infrastructure;

namespace ParkingShare.Tests;

// Starts the real API in memory for tests. Only the database is swapped for an EF Core in-memory
// store (so tests never touch the development SQL Server); the real settings come from test values.
public class TestWebAppFactory : WebApplicationFactory<Program>
{
    private readonly string _dbName = "tests-" + Guid.NewGuid();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("ConnectionStrings:DefaultConnection",
            "Server=localhost;Database=Test;Trusted_Connection=True;TrustServerCertificate=True");
        builder.UseSetting("Jwt:Key", "unit-test-only-signing-key-0123456789-abcdef");

        builder.ConfigureServices(services =>
        {
            var descriptor = services.Single(d => d.ServiceType == typeof(DbContextOptions<ApplicationDbContext>));
            services.Remove(descriptor);
            services.AddDbContext<ApplicationDbContext>(o => o.UseInMemoryDatabase(_dbName));
        });
    }
}
