using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ParkingShare.Core.Constants;
using ParkingShare.Core.DTOs;
using ParkingShare.Core.Interfaces;

namespace ParkingShare.API.Controllers;

[ApiController]
[Route("api/parking-spaces")]
public class ParkingSpacesController : ControllerBase
{
    private const string OwnerOrAdmin = Roles.Owner + "," + Roles.Admin;

    private readonly IParkingSpaceService _spaces;

    public ParkingSpacesController(IParkingSpaceService spaces) => _spaces = spaces;

    // The user id always comes from the validated JWT, never from the request body.
    private string UserId => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    private bool IsAdmin => User.IsInRole(Roles.Admin);

    /// <summary>Public: all active parking spaces.</summary>
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ParkingSpaceResponse>>> GetAll()
        => Ok(await _spaces.GetActiveAsync());

    /// <summary>Parking spaces of the authenticated owner (including inactive ones).</summary>
    [Authorize(Roles = OwnerOrAdmin)]
    [HttpGet("my")]
    public async Task<ActionResult<IReadOnlyList<ParkingSpaceResponse>>> GetMine()
        => Ok(await _spaces.GetMineAsync(UserId));

    /// <summary>Public for active spaces. A valid token of the owner/admin also reveals inactive ones.</summary>
    [HttpGet("{id:int}")]
    public async Task<ActionResult<ParkingSpaceResponse>> GetById(int id)
        => Ok(await _spaces.GetByIdAsync(id, User.FindFirstValue(ClaimTypes.NameIdentifier), IsAdmin));

    [Authorize(Roles = OwnerOrAdmin)]
    [HttpPost]
    public async Task<ActionResult<ParkingSpaceResponse>> Create(ParkingSpaceRequest request)
    {
        var created = await _spaces.CreateAsync(UserId, request);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [Authorize(Roles = OwnerOrAdmin)]
    [HttpPut("{id:int}")]
    public async Task<ActionResult<ParkingSpaceResponse>> Update(int id, ParkingSpaceRequest request)
        => Ok(await _spaces.UpdateAsync(id, UserId, IsAdmin, request));

    /// <summary>Deactivates (soft-deletes) the space so existing reservations stay valid.</summary>
    [Authorize(Roles = OwnerOrAdmin)]
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Deactivate(int id)
    {
        await _spaces.DeactivateAsync(id, UserId, IsAdmin);
        return NoContent();
    }
}
