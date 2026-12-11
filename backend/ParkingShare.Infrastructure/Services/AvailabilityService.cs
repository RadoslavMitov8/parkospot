using Microsoft.EntityFrameworkCore;
using ParkingShare.Core.DTOs;
using ParkingShare.Core.Entities;
using ParkingShare.Core.Exceptions;
using ParkingShare.Core.Interfaces;
using ParkingShare.Core.Rules;

namespace ParkingShare.Infrastructure.Services;

public class AvailabilityService : IAvailabilityService
{
    private readonly ApplicationDbContext _db;
    private readonly TimeProvider _time;

    public AvailabilityService(ApplicationDbContext db, TimeProvider time)
    {
        _db = db;
        _time = time;
    }

    public async Task<AvailabilityResponse> GetAsync(int parkingSpaceId, string? userId, bool isAdmin)
    {
        var space = await _db.ParkingSpaces.AsNoTracking().FirstOrDefaultAsync(p => p.Id == parkingSpaceId);

        if (space is null || (!space.IsActive && !isAdmin && space.OwnerId != userId))
            throw new NotFoundException("Parking space not found.");

        var periods = await _db.AvailabilitySchedules.AsNoTracking()
            .Where(a => a.ParkingSpaceId == parkingSpaceId)
            .OrderBy(a => a.DayOfWeek).ThenBy(a => a.StartTime)
            .ToListAsync();

        return new AvailabilityResponse
        {
            ParkingSpaceId = parkingSpaceId,
            TimeZone = ReservationPolicy.TimeZoneName,
            Periods = periods.Select(ToResponse).ToList()
        };
    }

    public Task<AvailabilityPeriodResponse> CreateAsync(
        int parkingSpaceId, string userId, bool isAdmin, AvailabilityPeriodRequest request)
        => SpaceLocking.RunAsync(_db, parkingSpaceId, async () =>
        {
            await EnsureCanModifyAsync(parkingSpaceId, userId, isAdmin);
            var (start, end) = ParseTimes(request);

            var existing = await LoadSchedulesAsync(parkingSpaceId);
            EnsureNoOverlap(existing, request.DayOfWeek, start, end, ignoreId: null);

            // Adding availability can never break an existing reservation, so no reservation check is needed.
            var period = new AvailabilitySchedule
            {
                ParkingSpaceId = parkingSpaceId,
                DayOfWeek = request.DayOfWeek,
                StartTime = start,
                EndTime = end
            };
            _db.AvailabilitySchedules.Add(period);
            await _db.SaveChangesAsync();
            return ToResponse(period);
        });

    public Task<AvailabilityPeriodResponse> UpdateAsync(
        int parkingSpaceId, int scheduleId, string userId, bool isAdmin, AvailabilityPeriodRequest request)
        => SpaceLocking.RunAsync(_db, parkingSpaceId, async () =>
        {
            await EnsureCanModifyAsync(parkingSpaceId, userId, isAdmin);
            var (start, end) = ParseTimes(request);

            var existing = await LoadSchedulesAsync(parkingSpaceId);
            var period = existing.FirstOrDefault(a => a.Id == scheduleId)
                ?? throw new NotFoundException("Availability period not found.");

            EnsureNoOverlap(existing, request.DayOfWeek, start, end, ignoreId: scheduleId);

            var proposed = existing.Where(a => a.Id != scheduleId)
                .Append(new AvailabilitySchedule { DayOfWeek = request.DayOfWeek, StartTime = start, EndTime = end })
                .ToList();
            await EnsureFutureReservationsStayValidAsync(parkingSpaceId, proposed);

            period.DayOfWeek = request.DayOfWeek;
            period.StartTime = start;
            period.EndTime = end;
            await _db.SaveChangesAsync();
            return ToResponse(period);
        });

    public Task DeleteAsync(int parkingSpaceId, int scheduleId, string userId, bool isAdmin)
        => SpaceLocking.RunAsync(_db, parkingSpaceId, async () =>
        {
            await EnsureCanModifyAsync(parkingSpaceId, userId, isAdmin);

            var existing = await LoadSchedulesAsync(parkingSpaceId);
            var period = existing.FirstOrDefault(a => a.Id == scheduleId)
                ?? throw new NotFoundException("Availability period not found.");

            await EnsureFutureReservationsStayValidAsync(parkingSpaceId, existing.Where(a => a.Id != scheduleId).ToList());

            _db.AvailabilitySchedules.Remove(period);
            await _db.SaveChangesAsync();
        });

    // 404 if the space is missing, 403 if the caller is neither its owner nor an admin.
    private async Task EnsureCanModifyAsync(int parkingSpaceId, string userId, bool isAdmin)
    {
        var ownerId = await _db.ParkingSpaces.AsNoTracking()
            .Where(p => p.Id == parkingSpaceId)
            .Select(p => p.OwnerId)
            .FirstOrDefaultAsync()
            ?? throw new NotFoundException("Parking space not found.");

        if (!isAdmin && ownerId != userId)
            throw new ForbiddenException("You can only change the availability of your own parking spaces.");
    }

    private Task<List<AvailabilitySchedule>> LoadSchedulesAsync(int parkingSpaceId)
        => _db.AvailabilitySchedules.Where(a => a.ParkingSpaceId == parkingSpaceId).ToListAsync();

    private static (TimeSpan Start, TimeSpan End) ParseTimes(AvailabilityPeriodRequest request)
    {
        if (!Enum.IsDefined(request.DayOfWeek))
            throw new ValidationFailedException("DayOfWeek must be a valid day of the week.");

        if (!ReservationPolicy.TryParseTimeOfDay(request.StartTime, out var start) || start >= ReservationPolicy.EndOfDay)
            throw new ValidationFailedException("StartTime must be in the format HH:mm (00:00 - 23:59).");

        if (!ReservationPolicy.TryParseTimeOfDay(request.EndTime, out var end))
            throw new ValidationFailedException("EndTime must be in the format HH:mm (or 24:00).");

        if (start >= end)
            throw new ValidationFailedException("StartTime must be earlier than EndTime.");

        return (start, end);
    }

    // Two periods on the same weekday may touch (08-12 and 12-18) but must not overlap.
    private static void EnsureNoOverlap(
        IEnumerable<AvailabilitySchedule> existing, DayOfWeek day, TimeSpan start, TimeSpan end, int? ignoreId)
    {
        var clash = existing.Any(a => a.Id != ignoreId && a.DayOfWeek == day && a.StartTime < end && a.EndTime > start);
        if (clash)
            throw new ConflictException("This period overlaps an existing availability period on the same day.", "AvailabilityOverlap");
    }

    // Safe policy: an availability change is rejected if any future active reservation would no longer be
    // fully inside the new schedule. The owner must cancel those reservations first.
    private async Task EnsureFutureReservationsStayValidAsync(int parkingSpaceId, IReadOnlyCollection<AvailabilitySchedule> proposed)
    {
        var now = _time.GetUtcNow().UtcDateTime;
        var future = await _db.Reservations.AsNoTracking()
            .Where(r => r.ParkingSpaceId == parkingSpaceId
                        && (r.Status == Core.Enums.ReservationStatus.Pending || r.Status == Core.Enums.ReservationStatus.Confirmed)
                        && r.EndTime > now)
            .ToListAsync();

        var broken = future.Count(r => !ReservationPolicy.IsCovered(r.StartTime, r.EndTime, proposed));
        if (broken > 0)
            throw new ConflictException(
                $"This change would invalidate {broken} existing future reservation(s). Cancel them first.",
                "ExistingReservations");
    }

    private static AvailabilityPeriodResponse ToResponse(AvailabilitySchedule a) => new()
    {
        Id = a.Id,
        DayOfWeek = a.DayOfWeek,
        StartTime = ReservationPolicy.FormatTimeOfDay(a.StartTime),
        EndTime = ReservationPolicy.FormatTimeOfDay(a.EndTime)
    };
}
