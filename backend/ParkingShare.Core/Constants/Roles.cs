namespace ParkingShare.Core.Constants;

public static class Roles
{
    public const string Driver = "Driver";
    public const string Owner = "Owner";
    public const string Admin = "Admin";

    // Roles a user may choose during public registration. Admin is intentionally missing.
    public static readonly string[] SelfRegistrable = { Driver, Owner };
}
