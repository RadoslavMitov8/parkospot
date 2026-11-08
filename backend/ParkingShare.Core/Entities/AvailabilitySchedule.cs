namespace ParkingShare.Core.Entities;

public class AvailabilitySchedule
{
    public int Id { get; set; }
    public int ParkingSpaceId { get; set; }
    public DayOfWeek DayOfWeek { get; set; }
    public TimeSpan StartTime { get; set; }
    public TimeSpan EndTime { get; set; }

    public ParkingSpace? ParkingSpace { get; set; }
}
