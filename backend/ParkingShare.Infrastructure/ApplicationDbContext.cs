using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using ParkingShare.Core.Entities;

namespace ParkingShare.Infrastructure;

public class ApplicationDbContext : IdentityDbContext<ApplicationUser>
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options)
    {
    }

    public DbSet<ParkingSpace> ParkingSpaces => Set<ParkingSpace>();
    public DbSet<AvailabilitySchedule> AvailabilitySchedules => Set<AvailabilitySchedule>();
    public DbSet<Reservation> Reservations => Set<Reservation>();
    public DbSet<Review> Reviews => Set<Review>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.Entity<ApplicationUser>(e =>
        {
            e.Property(u => u.FirstName).IsRequired().HasMaxLength(100);
            e.Property(u => u.LastName).IsRequired().HasMaxLength(100);
        });

        builder.Entity<ParkingSpace>(e =>
        {
            e.Property(p => p.Title).IsRequired().HasMaxLength(150);
            e.Property(p => p.Description).HasMaxLength(2000);
            e.Property(p => p.Address).IsRequired().HasMaxLength(300);
            e.Property(p => p.HourlyPrice).HasPrecision(10, 2);

            // Deleting a user must not silently delete their parking spaces.
            e.HasOne(p => p.Owner)
                .WithMany(u => u.ParkingSpaces)
                .HasForeignKey(p => p.OwnerId)
                .OnDelete(DeleteBehavior.Restrict);

            e.HasIndex(p => p.OwnerId);
            e.HasIndex(p => new { p.Latitude, p.Longitude });

            e.HasIndex(p => p.IsActive);

            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_ParkingSpaces_HourlyPrice", "[HourlyPrice] >= 0");
                t.HasCheckConstraint("CK_ParkingSpaces_Latitude", "[Latitude] BETWEEN -90 AND 90");
                t.HasCheckConstraint("CK_ParkingSpaces_Longitude", "[Longitude] BETWEEN -180 AND 180");
            });
        });

        builder.Entity<AvailabilitySchedule>(e =>
        {
            // Schedules belong to the space and are deleted with it.
            e.HasOne(a => a.ParkingSpace)
                .WithMany(p => p.AvailabilitySchedules)
                .HasForeignKey(a => a.ParkingSpaceId)
                .OnDelete(DeleteBehavior.Cascade);

            e.HasIndex(a => new { a.ParkingSpaceId, a.DayOfWeek });

            e.ToTable(t => t.HasCheckConstraint("CK_AvailabilitySchedules_Times", "[StartTime] < [EndTime]"));
        });

        builder.Entity<Reservation>(e =>
        {
            e.Property(r => r.TotalPrice).HasPrecision(10, 2);
            e.Property(r => r.Status).HasConversion<string>().HasMaxLength(20);

            // Reservations are history, so they are kept (Restrict) when a space or user is removed.
            e.HasOne(r => r.ParkingSpace)
                .WithMany(p => p.Reservations)
                .HasForeignKey(r => r.ParkingSpaceId)
                .OnDelete(DeleteBehavior.Restrict);

            e.HasOne(r => r.Driver)
                .WithMany(u => u.Reservations)
                .HasForeignKey(r => r.DriverId)
                .OnDelete(DeleteBehavior.Restrict);

            e.HasIndex(r => new { r.ParkingSpaceId, r.StartTime, r.EndTime });
            e.HasIndex(r => r.DriverId);

            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_Reservations_Times", "[StartTime] < [EndTime]");
                t.HasCheckConstraint("CK_Reservations_TotalPrice", "[TotalPrice] >= 0");
            });
        });

        builder.Entity<Review>(e =>
        {
            e.Property(r => r.Comment).HasMaxLength(1000);

            // One review per reservation.
            e.HasOne(r => r.Reservation)
                .WithOne(x => x.Review)
                .HasForeignKey<Review>(r => r.ReservationId)
                .OnDelete(DeleteBehavior.Cascade);

            e.HasIndex(r => r.ReservationId).IsUnique();

            e.ToTable(t => t.HasCheckConstraint("CK_Reviews_Rating", "[Rating] BETWEEN 1 AND 5"));
        });
    }
}
