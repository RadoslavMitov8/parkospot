using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace ParkingShare.Core.DTOs;

/// <summary>
/// Accepts only unambiguous ISO 8601 timestamps that carry a UTC marker or offset
/// ("2030-06-03T10:00:00Z" or "2030-06-03T13:00:00+03:00"). A timestamp without an offset is rejected with
/// 400, so the server never guesses a time zone.
/// </summary>
public class StrictDateTimeOffsetConverter : JsonConverter<DateTimeOffset>
{
    private static readonly Regex HasOffset = new(@"^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:\d{2})$",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    public override DateTimeOffset Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var text = reader.TokenType == JsonTokenType.String ? reader.GetString() : null;
        if (text is null || !HasOffset.IsMatch(text)
            || !DateTimeOffset.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.None, out var value))
        {
            throw new JsonException("Timestamps must be ISO 8601 with a UTC marker or offset, e.g. 2030-06-03T10:00:00Z.");
        }
        return value;
    }

    public override void Write(Utf8JsonWriter writer, DateTimeOffset value, JsonSerializerOptions options)
        => writer.WriteStringValue(value);
}

/// <summary>Used by check-availability, quote and create. The driver is never part of the request.</summary>
public class ReservationRequest
{
    [Range(1, int.MaxValue)]
    public int ParkingSpaceId { get; set; }

    [JsonConverter(typeof(StrictDateTimeOffsetConverter))]
    public DateTimeOffset StartTime { get; set; }

    [JsonConverter(typeof(StrictDateTimeOffsetConverter))]
    public DateTimeOffset EndTime { get; set; }
}

public class ReservationQuoteResponse
{
    public int ParkingSpaceId { get; set; }
    public bool Available { get; set; }

    /// <summary>Null when available. Otherwise one of: SpaceInactive, InvalidPeriod, InPast, InvalidDuration, OutsideAvailability, Overlap.</summary>
    public string? Reason { get; set; }
    public string? Message { get; set; }

    /// <summary>UTC.</summary>
    public DateTime StartTime { get; set; }
    public DateTime EndTime { get; set; }

    public int DurationMinutes { get; set; }
    public decimal HourlyPrice { get; set; }

    /// <summary>Server-calculated price. Null if the period itself is invalid.</summary>
    public decimal? TotalPrice { get; set; }
}

public class ReservationResponse
{
    public int Id { get; set; }
    public int ParkingSpaceId { get; set; }
    public string ParkingSpaceTitle { get; set; } = string.Empty;
    public string ParkingSpaceAddress { get; set; } = string.Empty;

    /// <summary>Privacy-friendly: first name and last initial only (e.g. "Ivan P.").</summary>
    public string DriverName { get; set; } = string.Empty;

    /// <summary>UTC.</summary>
    public DateTime StartTime { get; set; }
    public DateTime EndTime { get; set; }

    /// <summary>Total price in euro (EUR), calculated and stored by the server.</summary>
    public decimal TotalPrice { get; set; }

    /// <summary>Confirmed, Cancelled (or Pending/Completed, which this stage does not use).</summary>
    public string Status { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; }
    public DateTime? CancelledAt { get; set; }
}
