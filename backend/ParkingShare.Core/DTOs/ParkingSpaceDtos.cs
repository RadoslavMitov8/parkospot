using System.ComponentModel.DataAnnotations;

namespace ParkingShare.Core.DTOs;

// Used for both create and update. There is deliberately no OwnerId: the owner always comes from the JWT.
public class ParkingSpaceRequest : IValidatableObject
{
    [Required, StringLength(150, MinimumLength = 3)]
    public string Title { get; set; } = string.Empty;

    [StringLength(2000)]
    public string? Description { get; set; }

    [Required, StringLength(300, MinimumLength = 3)]
    public string Address { get; set; } = string.Empty;

    [Range(-90.0, 90.0)]
    public double Latitude { get; set; }

    [Range(-180.0, 180.0)]
    public double Longitude { get; set; }

    [Range(typeof(decimal), "0.01", "10000")]
    /// <summary>Price per hour in euro (EUR), the only currency the application supports.</summary>
    public decimal HourlyPrice { get; set; }

    /// <summary>Optional. Only used on update (to re-activate or hide a space). Defaults to active.</summary>
    public bool? IsActive { get; set; }

    // Money is stored with 2 decimals, so reject 3+ decimals instead of silently rounding.
    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (decimal.Round(HourlyPrice, 2) != HourlyPrice)
            yield return new ValidationResult("HourlyPrice can have at most 2 decimal places.", new[] { nameof(HourlyPrice) });
    }
}

public class ParkingSpaceResponse
{
    public int Id { get; set; }
    public string OwnerId { get; set; } = string.Empty;
    public string OwnerName { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string Address { get; set; } = string.Empty;
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    /// <summary>Price per hour in euro (EUR), the only currency the application supports.</summary>
    public decimal HourlyPrice { get; set; }
    public bool IsActive { get; set; }
    public DateTime CreatedAt { get; set; }
}
