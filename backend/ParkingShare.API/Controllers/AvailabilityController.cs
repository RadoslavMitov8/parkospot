using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ParkingShare.Core.Constants;
using ParkingShare.Core.DTOs;
using ParkingShare.Core.Interfaces;

namespace ParkingShare.API.Controllers;

[ApiController]
[Route("api/parking-spaces/{id:int}/availability")]
public class AvailabilityController : ControllerBase
{
    private const string OwnerOrAdmin = Roles.Owner + "," + Roles.Admin;

    private readonly IAvailabilityService _availability;

    public AvailabilityController(IAvailabilityService availability) => _availability = availability;

    private string UserId => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    private bool IsAdmin => User.IsInRole(Roles.Admin);

    /// <summary>Public: weekly availability of an active parking space (times are Europe/Sofia local time).</summary>
    [HttpGet]
    public async Task<ActionResult<AvailabilityResponse>> Get(int id)
        => Ok(await _availability.GetAsync(id, User.FindFirstValue(ClaimTypes.NameIdentifier), IsAdmin));

    [Authorize(Roles = OwnerOrAdmin)]
    [HttpPost]
    public async Task<ActionResult<AvailabilityPeriodResponse>> Create(int id, AvailabilityPeriodRequest request)
    {
        var created = await _availability.CreateAsync(id, UserId, IsAdmin, request);
        return CreatedAtAction(nameof(Get), new { id }, created);
    }

    [Authorize(Roles = OwnerOrAdmin)]
    [HttpPut("{scheduleId:int}")]
    public async Task<ActionResult<AvailabilityPeriodResponse>> Update(int id, int scheduleId, AvailabilityPeriodRequest request)
        => Ok(await _availability.UpdateAsync(id, scheduleId, UserId, IsAdmin, request));

    [Authorize(Roles = OwnerOrAdmin)]
    [HttpDelete("{scheduleId:int}")]
    public async Task<IActionResult> Delete(int id, int scheduleId)
    {
        await _availability.DeleteAsync(id, scheduleId, UserId, IsAdmin);
        return NoContent();
    }
}
