using Microsoft.EntityFrameworkCore;
using ParkingShare.Core.DTOs;
using ParkingShare.Core.Entities;
using ParkingShare.Core.Exceptions;
using ParkingShare.Core.Interfaces;

namespace ParkingShare.Infrastructure.Services;

public class ParkingSpaceService : IParkingSpaceService
{
    private readonly ApplicationDbContext _db;

    public ParkingSpaceService(ApplicationDbContext db) => _db = db;

    public async Task<IReadOnlyList<ParkingSpaceResponse>> GetActiveAsync()
    {
        var spaces = await _db.ParkingSpaces.AsNoTracking()
            .Include(p => p.Owner)
            .Where(p => p.IsActive)
            .OrderByDescending(p => p.CreatedAt)
            .ToListAsync();
        return spaces.Select(ToResponse).ToList();
    }

    public async Task<ParkingSpaceResponse> GetByIdAsync(int id, string? userId, bool isAdmin)
    {
        var space = await _db.ParkingSpaces.AsNoTracking()
            .Include(p => p.Owner)
            .FirstOrDefaultAsync(p => p.Id == id);

        // Hidden (inactive) spaces look like "not found" to everyone except the owner and admins.
        if (space is null || (!space.IsActive && !isAdmin && space.OwnerId != userId))
            throw new NotFoundException("Parking space not found.");

        return ToResponse(space);
    }

    public async Task<IReadOnlyList<ParkingSpaceResponse>> GetMineAsync(string ownerId)
    {
        var spaces = await _db.ParkingSpaces.AsNoTracking()
            .Include(p => p.Owner)
            .Where(p => p.OwnerId == ownerId)
            .OrderByDescending(p => p.CreatedAt)
            .ToListAsync();
        return spaces.Select(ToResponse).ToList();
    }

    public async Task<ParkingSpaceResponse> CreateAsync(string ownerId, ParkingSpaceRequest request)
    {
        var space = new ParkingSpace
        {
            OwnerId = ownerId,
            IsActive = request.IsActive ?? true,
            CreatedAt = DateTime.UtcNow
        };
        Apply(space, request);

        _db.ParkingSpaces.Add(space);
        await _db.SaveChangesAsync();

        await _db.Entry(space).Reference(p => p.Owner).LoadAsync();
        return ToResponse(space);
    }

    public async Task<ParkingSpaceResponse> UpdateAsync(int id, string userId, bool isAdmin, ParkingSpaceRequest request)
    {
        var space = await FindForModificationAsync(id, userId, isAdmin);

        Apply(space, request);
        if (request.IsActive.HasValue)
            space.IsActive = request.IsActive.Value;

        await _db.SaveChangesAsync();
        return ToResponse(space);
    }

    public async Task DeactivateAsync(int id, string userId, bool isAdmin)
    {
        var space = await FindForModificationAsync(id, userId, isAdmin);
        space.IsActive = false; // never a hard delete: reservations reference the space
        await _db.SaveChangesAsync();
    }

    // Loads a tracked space and enforces ownership: 404 if it does not exist, 403 if it belongs to someone else.
    private async Task<ParkingSpace> FindForModificationAsync(int id, string userId, bool isAdmin)
    {
        var space = await _db.ParkingSpaces.Include(p => p.Owner).FirstOrDefaultAsync(p => p.Id == id)
            ?? throw new NotFoundException("Parking space not found.");

        if (!isAdmin && space.OwnerId != userId)
            throw new ForbiddenException("You can only modify your own parking spaces.");

        return space;
    }

    private static void Apply(ParkingSpace space, ParkingSpaceRequest request)
    {
        space.Title = request.Title.Trim();
        space.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        space.Address = request.Address.Trim();
        space.Latitude = request.Latitude;
        space.Longitude = request.Longitude;
        space.HourlyPrice = request.HourlyPrice;
    }

    private static ParkingSpaceResponse ToResponse(ParkingSpace p) => new()
    {
        Id = p.Id,
        OwnerId = p.OwnerId,
        OwnerName = p.Owner is null ? string.Empty : $"{p.Owner.FirstName} {p.Owner.LastName}".Trim(),
        Title = p.Title,
        Description = p.Description,
        Address = p.Address,
        Latitude = p.Latitude,
        Longitude = p.Longitude,
        HourlyPrice = p.HourlyPrice,
        IsActive = p.IsActive,
        // SQL Server returns Kind=Unspecified; mark as UTC so JSON gets a "Z" suffix.
        CreatedAt = DateTime.SpecifyKind(p.CreatedAt, DateTimeKind.Utc)
    };
}
