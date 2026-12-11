using Microsoft.AspNetCore.Identity;
using ParkingShare.Core.Constants;
using ParkingShare.Core.DTOs;
using ParkingShare.Core.Entities;
using ParkingShare.Core.Exceptions;
using ParkingShare.Core.Interfaces;

namespace ParkingShare.Infrastructure.Services;

public class AuthService : IAuthService
{
    private readonly UserManager<ApplicationUser> _users;
    private readonly RoleManager<IdentityRole> _roles;
    private readonly JwtTokenService _tokens;

    public AuthService(UserManager<ApplicationUser> users, RoleManager<IdentityRole> roles, JwtTokenService tokens)
    {
        _users = users;
        _roles = roles;
        _tokens = tokens;
    }

    public async Task<AuthResponse> RegisterAsync(RegisterRequest request)
    {
        // Security rule: only Driver and Owner can be chosen publicly. "Admin" (or anything else) is rejected.
        var role = Roles.SelfRegistrable.FirstOrDefault(r =>
            string.Equals(r, request.Role?.Trim(), StringComparison.OrdinalIgnoreCase));
        if (role is null)
            throw new ValidationFailedException("Role must be either 'Driver' or 'Owner'.");

        var email = request.Email.Trim();
        if (await _users.FindByEmailAsync(email) is not null)
            throw new ConflictException("An account with this email already exists.");

        // Roles normally exist already (RoleSeeder at startup). This is only a fallback for a fresh database,
        // and it runs BEFORE the user is created so a failure cannot leave a user without a role.
        if (!await _roles.RoleExistsAsync(role))
            await _roles.CreateAsync(new IdentityRole(role));

        var user = new ApplicationUser
        {
            UserName = email,
            Email = email,
            FirstName = request.FirstName.Trim(),
            LastName = request.LastName.Trim()
        };

        // Identity hashes the password (PBKDF2); we never store or see the hash ourselves.
        var result = await _users.CreateAsync(user, request.Password);
        if (!result.Succeeded)
        {
            // A parallel request may have created the same email between our check and CreateAsync.
            if (result.Errors.Any(e => e.Code is "DuplicateEmail" or "DuplicateUserName"))
                throw new ConflictException("An account with this email already exists.");
            throw new ValidationFailedException("Registration failed.", result.Errors.Select(e => e.Description));
        }

        await _users.AddToRoleAsync(user, role);

        return BuildResponse(user, new List<string> { role });
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request)
    {
        var user = await _users.FindByEmailAsync(request.Email.Trim());

        // Same message for "unknown email" and "wrong password" so accounts cannot be enumerated.
        if (user is null || !await _users.CheckPasswordAsync(user, request.Password))
            throw new UnauthorizedAppException("Invalid email or password.");

        var roles = await _users.GetRolesAsync(user);
        return BuildResponse(user, roles);
    }

    public async Task<UserDto> GetCurrentUserAsync(string userId)
    {
        var user = await _users.FindByIdAsync(userId)
            ?? throw new UnauthorizedAppException("User no longer exists.");
        return ToDto(user, await _users.GetRolesAsync(user));
    }

    private AuthResponse BuildResponse(ApplicationUser user, IList<string> roles)
    {
        var (token, expires) = _tokens.CreateToken(user, roles);
        return new AuthResponse { Token = token, ExpiresAtUtc = expires, User = ToDto(user, roles) };
    }

    private static UserDto ToDto(ApplicationUser user, IList<string> roles) => new()
    {
        Id = user.Id,
        Email = user.Email ?? string.Empty,
        FirstName = user.FirstName,
        LastName = user.LastName,
        Roles = roles
    };
}
