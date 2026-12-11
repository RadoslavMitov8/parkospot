using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ParkingShare.Core.Constants;
using ParkingShare.Core.DTOs;
using ParkingShare.Core.Interfaces;

namespace ParkingShare.API.Controllers;

[ApiController]
[Route("api/reservations")]
public class ReservationsController : ControllerBase
{
    private const string OwnerOrAdmin = Roles.Owner + "," + Roles.Admin;

    private readonly IReservationService _reservations;

    public ReservationsController(IReservationService reservations) => _reservations = reservations;

    // The user always comes from the validated JWT, never from the request.
    private string UserId => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    private bool IsAdmin => User.IsInRole(Roles.Admin);

    /// <summary>Public: is the space free for this period, and what would it cost?</summary>
    [HttpPost("check-availability")]
    public async Task<ActionResult<ReservationQuoteResponse>> CheckAvailability(ReservationRequest request)
        => Ok(await _reservations.QuoteAsync(request));

    /// <summary>Public: server-calculated price and availability. Creates nothing.</summary>
    [HttpPost("quote")]
    public async Task<ActionResult<ReservationQuoteResponse>> Quote(ReservationRequest request)
        => Ok(await _reservations.QuoteAsync(request));

    [Authorize]
    [HttpPost]
    public async Task<ActionResult<ReservationResponse>> Create(ReservationRequest request)
    {
        var created = await _reservations.CreateAsync(UserId, request);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [Authorize]
    [HttpGet("{id:int}")]
    public async Task<ActionResult<ReservationResponse>> GetById(int id)
        => Ok(await _reservations.GetByIdAsync(id, UserId, IsAdmin));

    /// <summary>Reservations made by the signed-in user.</summary>
    [Authorize]
    [HttpGet("my")]
    public async Task<ActionResult<IReadOnlyList<ReservationResponse>>> GetMine()
        => Ok(await _reservations.GetMineAsync(UserId));

    /// <summary>Reservations of the signed-in owner's parking spaces.</summary>
    [Authorize(Roles = OwnerOrAdmin)]
    [HttpGet("owner")]
    public async Task<ActionResult<IReadOnlyList<ReservationResponse>>> GetForOwner()
        => Ok(await _reservations.GetForOwnerAsync(UserId));

    [Authorize]
    [HttpPost("{id:int}/cancel")]
    public async Task<ActionResult<ReservationResponse>> Cancel(int id)
        => Ok(await _reservations.CancelAsync(id, UserId, IsAdmin));
}
