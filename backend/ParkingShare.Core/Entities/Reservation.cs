using ParkingShare.Core.Enums;

namespace ParkingShare.Core.Entities;

public class Reservation
{
    public int Id { get; set; }
    public int ParkingSpaceId { get; set; }
    public string DriverId { get; set; } = string.Empty;

    // Both times are stored in UTC.
    public DateTime StartTime { get; set; }
    public DateTime EndTime { get; set; }

    public decimal TotalPrice { get; set; }
    public ReservationStatus Status { get; set; } = ReservationStatus.Pending;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ParkingSpace? ParkingSpace { get; set; }
    public ApplicationUser? Driver { get; set; }
    public Review? Review { get; set; }
}
