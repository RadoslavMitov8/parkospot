using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace ParkingShare.Core.DTOs;

// One weekly recurring window, e.g. Monday 08:00-18:00 in the parking space's local time (Europe/Sofia).
public class AvailabilityPeriodRequest
{
    /// <summary>Day name ("Monday") or number (0 = Sunday ... 6 = Saturday).</summary>
    [JsonConverter(typeof(JsonStringEnumConverter))]
    public DayOfWeek DayOfWeek { get; set; }

    /// <summary>"HH:mm", 24-hour clock, local time.</summary>
    [Required]
    public string StartTime { get; set; } = string.Empty;

    /// <summary>"HH:mm" or "24:00" for the end of the day.</summary>
    [Required]
    public string EndTime { get; set; } = string.Empty;
}

public class AvailabilityPeriodResponse
{
    public int Id { get; set; }

    [JsonConverter(typeof(JsonStringEnumConverter))]
    public DayOfWeek DayOfWeek { get; set; }

    public string StartTime { get; set; } = string.Empty;
    public string EndTime { get; set; } = string.Empty;
}

public class AvailabilityResponse
{
    public int ParkingSpaceId { get; set; }

    /// <summary>The time zone in which the weekly times are expressed.</summary>
    public string TimeZone { get; set; } = string.Empty;

    public List<AvailabilityPeriodResponse> Periods { get; set; } = new();
}
