using Microsoft.EntityFrameworkCore;
using ParkingShare.Core.DTOs;
using ParkingShare.Core.Entities;
using ParkingShare.Core.Enums;
using ParkingShare.Core.Exceptions;
using ParkingShare.Core.Interfaces;
using ParkingShare.Core.Rules;

namespace ParkingShare.Infrastructure.Services;

public class ReservationService : IReservationService
{
    private readonly ApplicationDbContext _db;
    private readonly TimeProvider _time;

    public ReservationService(ApplicationDbContext db, TimeProvider time)
    {
        _db = db;
        _time = time;
    }

    // The outcome of checking a requested period against every rule.
    private sealed record Evaluation(string? Reason, string? Message, decimal? Price)
    {
        public bool Available => Reason is null;
    }

    public async Task<ReservationQuoteResponse> QuoteAsync(ReservationRequest request)
    {
        var (start, end) = ToUtc(request);
        var space = await _db.ParkingSpaces.AsNoTracking().FirstOrDefaultAsync(p => p.Id == request.ParkingSpaceId)
            ?? throw new NotFoundException("Parking space not found.");

        var result = await EvaluateAsync(space, start, end);

        return new ReservationQuoteResponse
        {
            ParkingSpaceId = space.Id,
            Available = result.Available,
            Reason = result.Reason,
            Message = result.Message,
            StartTime = start,
            EndTime = end,
            DurationMinutes = end > start ? (int)(end - start).TotalMinutes : 0,
            HourlyPrice = space.HourlyPrice,
            TotalPrice = result.Price
        };
    }

    public async Task<ReservationResponse> CreateAsync(string driverId, ReservationRequest request)
    {
        var (start, end) = ToUtc(request);

        // Everything between "lock the space" and "commit" runs while no other request can book this space.
        var reservationId = await SpaceLocking.RunAsync(_db, request.ParkingSpaceId, async () =>
        {
            var space = await _db.ParkingSpaces.FirstOrDefaultAsync(p => p.Id == request.ParkingSpaceId)
                ?? throw new NotFoundException("Parking space not found.");

            if (space.OwnerId == driverId)
                throw new ForbiddenException("You cannot reserve your own parking space.", "OwnSpace");

            // Availability is re-checked and the price recalculated here; nothing from an earlier quote is trusted.
            var result = await EvaluateAsync(space, start, end);
            if (!result.Available)
                throw ToException(result);

            var reservation = new Reservation
            {
                ParkingSpaceId = space.Id,
                DriverId = driverId,
                StartTime = start,
                EndTime = end,
                TotalPrice = result.Price!.Value, // stored: later price changes never alter this reservation
                Status = ReservationStatus.Confirmed,
                CreatedAt = _time.GetUtcNow().UtcDateTime
            };
            _db.Reservations.Add(reservation);
            await _db.SaveChangesAsync();
            return reservation.Id;
        });

        return ToResponse(await LoadAsync(reservationId, tracking: false));
    }

    public async Task<ReservationResponse> GetByIdAsync(int id, string userId, bool isAdmin)
    {
        var reservation = await LoadAsync(id, tracking: false);
        EnsureCanAccess(reservation, userId, isAdmin);
        return ToResponse(reservation);
    }

    public async Task<IReadOnlyList<ReservationResponse>> GetMineAsync(string driverId)
    {
        var list = await Query(tracking: false)
            .Where(r => r.DriverId == driverId)
            .OrderByDescending(r => r.StartTime)
            .ToListAsync();
        return list.Select(ToResponse).ToList();
    }

    public async Task<IReadOnlyList<ReservationResponse>> GetForOwnerAsync(string ownerId)
    {
        var list = await Query(tracking: false)
            .Where(r => r.ParkingSpace!.OwnerId == ownerId)
            .OrderByDescending(r => r.StartTime)
            .ToListAsync();
        return list.Select(ToResponse).ToList();
    }

    public async Task<ReservationResponse> CancelAsync(int id, string userId, bool isAdmin)
    {
        var reservation = await LoadAsync(id, tracking: true);
        EnsureCanAccess(reservation, userId, isAdmin);

        if (reservation.Status == ReservationStatus.Cancelled)
            throw new ConflictException("This reservation is already cancelled.", "AlreadyCancelled");

        var now = _time.GetUtcNow().UtcDateTime;
        if (!ReservationPolicy.IsBlocking(reservation.Status) || reservation.StartTime <= now)
            throw new ConflictException("Only reservations that have not started yet can be cancelled.", "CannotCancel");

        // The row is kept for history; it simply stops blocking the space.
        reservation.Status = ReservationStatus.Cancelled;
        reservation.CancelledAt = now;
        await _db.SaveChangesAsync();
        return ToResponse(reservation);
    }

    // ---- rules --------------------------------------------------------------------------------------------

    private async Task<Evaluation> EvaluateAsync(ParkingSpace space, DateTime start, DateTime end)
    {
        if (!space.IsActive)
            return new Evaluation("SpaceInactive", "This parking space is not accepting reservations.", null);

        if (end <= start)
            return new Evaluation("InvalidPeriod", "The end time must be after the start time.", null);

        if (start <= _time.GetUtcNow().UtcDateTime)
            return new Evaluation("InPast", "The start time must be in the future.", null);

        var duration = end - start;
        if (duration < ReservationPolicy.MinDuration || duration > ReservationPolicy.MaxDuration)
            return new Evaluation("InvalidDuration",
                $"A reservation must last between {ReservationPolicy.MinDuration.TotalMinutes} minutes and {ReservationPolicy.MaxDuration.TotalDays} days.",
                null);

        var price = ReservationPolicy.CalculatePrice(space.HourlyPrice, start, end);

        var schedules = await _db.AvailabilitySchedules.AsNoTracking()
            .Where(a => a.ParkingSpaceId == space.Id)
            .ToListAsync();
        if (!ReservationPolicy.IsCovered(start, end, schedules))
            return new Evaluation("OutsideAvailability", "The requested period is outside the owner's availability.", price);

        // Half-open intervals [start, end): back-to-back reservations (12:00 end, 12:00 start) do not overlap.
        var overlaps = await _db.Reservations.AsNoTracking().AnyAsync(r =>
            r.ParkingSpaceId == space.Id
            && (r.Status == ReservationStatus.Pending || r.Status == ReservationStatus.Confirmed)
            && r.StartTime < end
            && r.EndTime > start);
        if (overlaps)
            return new Evaluation("Overlap", "The parking space is already reserved for part of this period.", price);

        return new Evaluation(null, null, price);
    }

    private static AppException ToException(Evaluation result) => result.Reason switch
    {
        "InvalidPeriod" or "InPast" or "InvalidDuration"
            => new ValidationFailedException(result.Message!, code: result.Reason),
        _ => new ConflictException(result.Message!, result.Reason)
    };

    // Converts the (offset-carrying) request times to UTC.
    private static (DateTime Start, DateTime End) ToUtc(ReservationRequest request)
        => (request.StartTime.UtcDateTime, request.EndTime.UtcDateTime);

    // ---- data access --------------------------------------------------------------------------------------

    private IQueryable<Reservation> Query(bool tracking)
    {
        var query = _db.Reservations.Include(r => r.ParkingSpace).Include(r => r.Driver).AsQueryable();
        return tracking ? query : query.AsNoTracking();
    }

    private async Task<Reservation> LoadAsync(int id, bool tracking)
        => await Query(tracking).FirstOrDefaultAsync(r => r.Id == id)
           ?? throw new NotFoundException("Reservation not found.");

    // Only the driver, the owner of the reserved space and admins may see or cancel a reservation.
    private static void EnsureCanAccess(Reservation reservation, string userId, bool isAdmin)
    {
        if (isAdmin || reservation.DriverId == userId || reservation.ParkingSpace!.OwnerId == userId)
            return;
        throw new ForbiddenException("You do not have access to this reservation.");
    }

    private static ReservationResponse ToResponse(Reservation r) => new()
    {
        Id = r.Id,
        ParkingSpaceId = r.ParkingSpaceId,
        ParkingSpaceTitle = r.ParkingSpace?.Title ?? string.Empty,
        ParkingSpaceAddress = r.ParkingSpace?.Address ?? string.Empty,
        DriverName = ShortName(r.Driver),
        StartTime = DateTime.SpecifyKind(r.StartTime, DateTimeKind.Utc),
        EndTime = DateTime.SpecifyKind(r.EndTime, DateTimeKind.Utc),
        TotalPrice = r.TotalPrice,
        Status = r.Status.ToString(),
        CreatedAt = DateTime.SpecifyKind(r.CreatedAt, DateTimeKind.Utc),
        CancelledAt = r.CancelledAt is null ? null : DateTime.SpecifyKind(r.CancelledAt.Value, DateTimeKind.Utc)
    };

    // Owners only learn the driver's first name and last initial, never an email or phone.
    private static string ShortName(ApplicationUser? user)
    {
        if (user is null) return string.Empty;
        var initial = string.IsNullOrWhiteSpace(user.LastName) ? "" : $" {user.LastName.Trim()[0]}.";
        return user.FirstName.Trim() + initial;
    }
}
