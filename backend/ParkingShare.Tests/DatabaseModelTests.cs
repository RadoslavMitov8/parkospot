using Microsoft.EntityFrameworkCore;
using ParkingShare.Core.Entities;
using ParkingShare.Infrastructure;

namespace ParkingShare.Tests;

public class DatabaseModelTests
{
    // Building the model does not open a connection, so no real SQL Server is needed.
    private static ApplicationDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlServer("Server=localhost;Database=Test;Trusted_Connection=True;TrustServerCertificate=True")
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public void MoneyColumns_UseDecimalWithPrecision()
    {
        using var context = CreateContext();

        var price = context.Model.FindEntityType(typeof(ParkingSpace))!.FindProperty(nameof(ParkingSpace.HourlyPrice))!;
        var total = context.Model.FindEntityType(typeof(Reservation))!.FindProperty(nameof(Reservation.TotalPrice))!;

        Assert.Equal(10, price.GetPrecision());
        Assert.Equal(2, price.GetScale());
        Assert.Equal(10, total.GetPrecision());
        Assert.Equal(2, total.GetScale());
    }

    [Fact]
    public void Reservations_AreKeptWhenSpaceOrDriverIsDeleted_AndReviewIsUniquePerReservation()
    {
        using var context = CreateContext();
        var reservation = context.Model.FindEntityType(typeof(Reservation))!;
        var review = context.Model.FindEntityType(typeof(Review))!;

        Assert.All(reservation.GetForeignKeys(), fk => Assert.Equal(DeleteBehavior.Restrict, fk.DeleteBehavior));
        Assert.Contains(review.GetForeignKeys(), fk => fk.IsUnique);
    }
}
