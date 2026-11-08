using Microsoft.AspNetCore.Identity;

namespace ParkingShare.Core.Entities;

public class ApplicationUser : IdentityUser
{
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<ParkingSpace> ParkingSpaces { get; set; } = new List<ParkingSpace>();
    public ICollection<Reservation> Reservations { get; set; } = new List<Reservation>();
}
