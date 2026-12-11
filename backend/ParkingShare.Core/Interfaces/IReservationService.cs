using ParkingShare.Core.DTOs;

namespace ParkingShare.Core.Interfaces;

public interface IReservationService
{
    /// <summary>Availability and price for a period, without creating anything. Also used for "check availability".</summary>
    Task<ReservationQuoteResponse> QuoteAsync(ReservationRequest request);

    /// <summary>Re-validates everything and recalculates the price inside a locked transaction, then saves.</summary>
    Task<ReservationResponse> CreateAsync(string driverId, ReservationRequest request);

    /// <summary>Visible to the driver, the owner of the space and admins only.</summary>
    Task<ReservationResponse> GetByIdAsync(int id, string userId, bool isAdmin);

    Task<IReadOnlyList<ReservationResponse>> GetMineAsync(string driverId);
    Task<IReadOnlyList<ReservationResponse>> GetForOwnerAsync(string ownerId);

    /// <summary>Allowed for the driver, the space owner and admins, only for reservations that have not started.</summary>
    Task<ReservationResponse> CancelAsync(int id, string userId, bool isAdmin);
}
