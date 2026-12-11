namespace ParkingShare.Infrastructure.Services;

// Bound from the "Jwt" configuration section. The Key must come from user-secrets or an
// environment variable (Jwt__Key), never from a tracked file.
public class JwtSettings
{
    public const string SectionName = "Jwt";

    public string Key { get; set; } = string.Empty;
    public string Issuer { get; set; } = "ParkingShare";
    public string Audience { get; set; } = "ParkingShare.Frontend";
    public int ExpiryMinutes { get; set; } = 120;
}
