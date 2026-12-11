using ParkingShare.Core.Entities;
using ParkingShare.Core.Rules;

namespace ParkingShare.Tests;

public class ReservationPolicyTests
{
    private static AvailabilitySchedule Window(DayOfWeek day, string from, string to)
    {
        Assert.True(ReservationPolicy.TryParseTimeOfDay(from, out var f));
        Assert.True(ReservationPolicy.TryParseTimeOfDay(to, out var t));
        return new AvailabilitySchedule { DayOfWeek = day, StartTime = f, EndTime = t };
    }

    // Builds a UTC instant from Sofia wall-clock time.
    private static DateTime Sofia(int y, int m, int d, int h, int min = 0)
        => TimeZoneInfo.ConvertTimeToUtc(new DateTime(y, m, d, h, min, 0, DateTimeKind.Unspecified), ReservationPolicy.TimeZone);

    [Theory]
    [InlineData("4.00", 150, "10.00")]   // 2h30m at 4.00/h
    [InlineData("2.50", 60, "2.50")]
    [InlineData("3.33", 30, "1.67")]     // 1.665 rounds half away from zero
    [InlineData("1.00", 45, "0.75")]
    public void CalculatePrice_UsesExactDurationAndRoundsToTwoDecimals(string hourly, int minutes, string expected)
    {
        var start = new DateTime(2030, 1, 1, 10, 0, 0, DateTimeKind.Utc);

        var price = ReservationPolicy.CalculatePrice(decimal.Parse(hourly, System.Globalization.CultureInfo.InvariantCulture),
            start, start.AddMinutes(minutes));

        Assert.Equal(decimal.Parse(expected, System.Globalization.CultureInfo.InvariantCulture), price);
    }

    [Theory]
    [InlineData("08:00", true)]
    [InlineData("23:59", true)]
    [InlineData("24:00", true)]
    [InlineData("8:00", false)]
    [InlineData("24:01", false)]
    [InlineData("12:60", false)]
    [InlineData("noon", false)]
    public void TryParseTimeOfDay_AcceptsOnlyHHmmOr2400(string text, bool valid)
        => Assert.Equal(valid, ReservationPolicy.TryParseTimeOfDay(text, out _));

    [Fact]
    public void IsCovered_InsideWindow_True_AndBoundariesAreInclusiveExclusive()
    {
        // 2030-06-03 is a Monday.
        var schedules = new[] { Window(DayOfWeek.Monday, "08:00", "12:00") };

        Assert.True(ReservationPolicy.IsCovered(Sofia(2030, 6, 3, 8), Sofia(2030, 6, 3, 12), schedules));
        Assert.True(ReservationPolicy.IsCovered(Sofia(2030, 6, 3, 9), Sofia(2030, 6, 3, 10), schedules));
        Assert.False(ReservationPolicy.IsCovered(Sofia(2030, 6, 3, 7, 59), Sofia(2030, 6, 3, 9), schedules));
        Assert.False(ReservationPolicy.IsCovered(Sofia(2030, 6, 3, 11), Sofia(2030, 6, 3, 12, 1), schedules));
    }

    [Fact]
    public void IsCovered_WrongWeekday_False()
    {
        var schedules = new[] { Window(DayOfWeek.Tuesday, "00:00", "24:00") };

        Assert.False(ReservationPolicy.IsCovered(Sofia(2030, 6, 3, 9), Sofia(2030, 6, 3, 10), schedules)); // Monday
    }

    [Fact]
    public void IsCovered_AdjacentWindows_AreTreatedAsOne()
    {
        var schedules = new[]
        {
            Window(DayOfWeek.Monday, "08:00", "12:00"),
            Window(DayOfWeek.Monday, "12:00", "18:00")
        };

        Assert.True(ReservationPolicy.IsCovered(Sofia(2030, 6, 3, 10), Sofia(2030, 6, 3, 14), schedules));
    }

    [Fact]
    public void IsCovered_GapBetweenWindows_False()
    {
        var schedules = new[]
        {
            Window(DayOfWeek.Monday, "08:00", "12:00"),
            Window(DayOfWeek.Monday, "13:00", "18:00")
        };

        Assert.False(ReservationPolicy.IsCovered(Sofia(2030, 6, 3, 11), Sofia(2030, 6, 3, 14), schedules));
    }

    [Fact]
    public void IsCovered_AcrossMidnight_NeedsBothDays()
    {
        var onlyMonday = new[] { Window(DayOfWeek.Monday, "00:00", "24:00") };
        var bothDays = new[] { Window(DayOfWeek.Monday, "00:00", "24:00"), Window(DayOfWeek.Tuesday, "00:00", "24:00") };
        var start = Sofia(2030, 6, 3, 22);
        var end = Sofia(2030, 6, 4, 2);

        Assert.False(ReservationPolicy.IsCovered(start, end, onlyMonday));
        Assert.True(ReservationPolicy.IsCovered(start, end, bothDays));
    }

    [Fact]
    public void IsCovered_UsesSofiaLocalTime_InWinterAndSummer()
    {
        var schedules = new[] { Window(DayOfWeek.Monday, "08:00", "10:00") };

        // Winter 2030-01-07 (Monday, UTC+2): 08:00 Sofia = 06:00 UTC.
        Assert.True(ReservationPolicy.IsCovered(new DateTime(2030, 1, 7, 6, 0, 0, DateTimeKind.Utc),
            new DateTime(2030, 1, 7, 8, 0, 0, DateTimeKind.Utc), schedules));
        // Summer 2030-07-01 (Monday, UTC+3): 08:00 Sofia = 05:00 UTC, so 06:00 UTC is already 09:00 local.
        Assert.True(ReservationPolicy.IsCovered(new DateTime(2030, 7, 1, 5, 0, 0, DateTimeKind.Utc),
            new DateTime(2030, 7, 1, 7, 0, 0, DateTimeKind.Utc), schedules));
        Assert.False(ReservationPolicy.IsCovered(new DateTime(2030, 7, 1, 6, 0, 0, DateTimeKind.Utc),
            new DateTime(2030, 7, 1, 8, 0, 0, DateTimeKind.Utc), schedules));
    }
}
