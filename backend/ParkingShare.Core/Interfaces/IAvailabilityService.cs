using ParkingShare.Core.DTOs;

namespace ParkingShare.Core.Interfaces;

public interface IAvailabilityService
{
    /// <summary>Public for active spaces. Inactive spaces are only visible to their owner and admins.</summary>
    Task<AvailabilityResponse> GetAsync(int parkingSpaceId, string? userId, bool isAdmin);

    Task<AvailabilityPeriodResponse> CreateAsync(int parkingSpaceId, string userId, bool isAdmin, AvailabilityPeriodRequest request);

    Task<AvailabilityPeriodResponse> UpdateAsync(int parkingSpaceId, int scheduleId, string userId, bool isAdmin, AvailabilityPeriodRequest request);

    Task DeleteAsync(int parkingSpaceId, int scheduleId, string userId, bool isAdmin);
}
