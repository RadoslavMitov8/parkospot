using ParkingShare.Core.DTOs;

namespace ParkingShare.Core.Interfaces;

public interface IParkingSpaceService
{
    Task<IReadOnlyList<ParkingSpaceResponse>> GetActiveAsync();

    /// <summary>Inactive spaces are only visible to their owner and to admins.</summary>
    Task<ParkingSpaceResponse> GetByIdAsync(int id, string? userId, bool isAdmin);

    Task<IReadOnlyList<ParkingSpaceResponse>> GetMineAsync(string ownerId);
    Task<ParkingSpaceResponse> CreateAsync(string ownerId, ParkingSpaceRequest request);
    Task<ParkingSpaceResponse> UpdateAsync(int id, string userId, bool isAdmin, ParkingSpaceRequest request);

    /// <summary>Soft delete: sets IsActive = false so reservation history is preserved.</summary>
    Task DeactivateAsync(int id, string userId, bool isAdmin);
}
