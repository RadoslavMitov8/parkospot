using System.Globalization;
using System.Text.RegularExpressions;
using ParkingShare.Core.Entities;
using ParkingShare.Core.Enums;

namespace ParkingShare.Core.Rules;

/// <summary>
/// Pure business rules for availability and reservations (no database access), so they are easy to unit test.
///
/// Time policy:
///  - Reservation StartTime/EndTime are stored and returned in UTC.
///  - Weekly availability (DayOfWeek + StartTime/EndTime) is local wall-clock time of the parking space,
///    i.e. Europe/Sofia, including daylight saving time. "08:00" always means 08:00 in Sofia.
/// </summary>
public static class ReservationPolicy
{
    public const string TimeZoneName = "Europe/Sofia";

    public static readonly TimeSpan MinDuration = TimeSpan.FromMinutes(30);
    public static readonly TimeSpan MaxDuration = TimeSpan.FromDays(7);

    // SQL Server's "time" type cannot hold 24:00, so "24:00" (end of day) is stored as the largest valid time.
    public static readonly TimeSpan EndOfDay = TimeSpan.FromDays(1) - TimeSpan.FromTicks(1);

    // Statuses that occupy the parking space. Cancelled (and finished) reservations never block anyone.
    public static bool IsBlocking(ReservationStatus status)
        => status == ReservationStatus.Pending || status == ReservationStatus.Confirmed;

    private static readonly Lazy<TimeZoneInfo> Sofia = new(() =>
    {
        try { return TimeZoneInfo.FindSystemTimeZoneById(TimeZoneName); }
        catch (Exception ex) when (ex is TimeZoneNotFoundException or InvalidTimeZoneException)
        {
            return TimeZoneInfo.FindSystemTimeZoneById("FLE Standard Time"); // Windows id of the same zone
        }
    });

    public static TimeZoneInfo TimeZone => Sofia.Value;

    private static readonly Regex TimePattern = new(@"^([01]\d|2[0-3]):[0-5]\d$", RegexOptions.Compiled);

    /// <summary>Parses "HH:mm" (00:00–23:59) or "24:00" for end of day.</summary>
    public static bool TryParseTimeOfDay(string? text, out TimeSpan time)
    {
        time = default;
        if (text == "24:00")
        {
            time = EndOfDay;
            return true;
        }
        if (text is null || !TimePattern.IsMatch(text)) return false;
        time = TimeSpan.ParseExact(text, @"hh\:mm", CultureInfo.InvariantCulture);
        return true;
    }

    public static string FormatTimeOfDay(TimeSpan time)
        => time >= EndOfDay ? "24:00" : time.ToString(@"hh\:mm", CultureInfo.InvariantCulture);

    /// <summary>
    /// True when the whole UTC period [startUtc, endUtc) lies inside the weekly schedule.
    /// The period is converted to Sofia local time and split at local midnights; each day's piece must be
    /// covered by that weekday's windows (adjacent windows such as 08–12 and 12–18 count as one).
    /// </summary>
    public static bool IsCovered(DateTime startUtc, DateTime endUtc, IReadOnlyCollection<AvailabilitySchedule> schedules)
    {
        var localStart = TimeZoneInfo.ConvertTimeFromUtc(startUtc, TimeZone);
        var localEnd = TimeZoneInfo.ConvertTimeFromUtc(endUtc, TimeZone);

        for (var day = localStart.Date; day < localEnd; day = day.AddDays(1))
        {
            var pieceStart = localStart > day ? localStart : day;
            var nextDay = day.AddDays(1);
            var pieceEnd = localEnd < nextDay ? localEnd : nextDay;
            if (pieceEnd <= pieceStart) continue;

            var needFrom = pieceStart - day;
            var needTo = pieceEnd - day;

            var cursor = needFrom;
            foreach (var window in schedules.Where(s => s.DayOfWeek == day.DayOfWeek).OrderBy(s => s.StartTime))
            {
                var windowEnd = window.EndTime >= EndOfDay ? TimeSpan.FromDays(1) : window.EndTime;
                if (window.StartTime <= cursor && windowEnd > cursor)
                    cursor = windowEnd;
            }

            if (cursor < needTo) return false;
        }

        return true;
    }

    /// <summary>
    /// Total = hourly price × exact duration in hours, using decimal arithmetic, rounded to 2 decimals
    /// (half away from zero). Example: 4.00 × 2h30m = 10.00.
    /// </summary>
    public static decimal CalculatePrice(decimal hourlyPrice, DateTime startUtc, DateTime endUtc)
    {
        var hours = (decimal)(endUtc - startUtc).Ticks / TimeSpan.TicksPerHour;
        return decimal.Round(hourlyPrice * hours, 2, MidpointRounding.AwayFromZero);
    }
}
