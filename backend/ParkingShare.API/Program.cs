using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using ParkingShare.Core.Entities;
using ParkingShare.Core.Exceptions;
using ParkingShare.Core.Interfaces;
using ParkingShare.Infrastructure;
using ParkingShare.Infrastructure.Services;

var builder = WebApplication.CreateBuilder(args);

// Connection string comes from configuration (user-secrets or environment variable), never from source code.
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
if (string.IsNullOrWhiteSpace(connectionString))
{
    throw new InvalidOperationException(
        "Connection string 'DefaultConnection' is not configured. See README.md.");
}

builder.Services.AddDbContext<ApplicationDbContext>(options =>
    options.UseSqlServer(connectionString));

// JWT settings. The signing key must also come from user-secrets / environment (Jwt__Key).
var jwtSettings = builder.Configuration.GetSection(JwtSettings.SectionName).Get<JwtSettings>() ?? new JwtSettings();
if (string.IsNullOrWhiteSpace(jwtSettings.Key) || jwtSettings.Key.Length < 32)
{
    throw new InvalidOperationException(
        "Configuration value 'Jwt:Key' is missing or shorter than 32 characters. See README.md.");
}
builder.Services.Configure<JwtSettings>(builder.Configuration.GetSection(JwtSettings.SectionName));

// ASP.NET Core Identity: users, roles and password hashing, stored through EF Core.
builder.Services.AddIdentityCore<ApplicationUser>(options =>
    {
        options.User.RequireUniqueEmail = true;
        options.Password.RequiredLength = 8;
        options.Password.RequireDigit = true;
        options.Password.RequireLowercase = true;
        options.Password.RequireUppercase = true;
        options.Password.RequireNonAlphanumeric = false;
    })
    .AddRoles<IdentityRole>()
    .AddEntityFrameworkStores<ApplicationDbContext>();

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtSettings.Issuer,
            ValidateAudience = true,
            ValidAudience = jwtSettings.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSettings.Key)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(1)
        };
    });
builder.Services.AddAuthorization();

builder.Services.AddScoped<JwtTokenService>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IParkingSpaceService, ParkingSpaceService>();
builder.Services.AddScoped<IAvailabilityService, AvailabilityService>();
builder.Services.AddScoped<IReservationService, ReservationService>();
builder.Services.AddSingleton(TimeProvider.System);

// Allow the Vite dev server to call the API. Extra origins can be added with Cors:AllowedOrigins.
var corsOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? new[] { "http://localhost:5173", "http://127.0.0.1:5173" };
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy => policy
        .WithOrigins(corsOrigins)
        .AllowAnyHeader()
        .AllowAnyMethod());
});

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    // Adds the "Authorize" button to Swagger UI so protected endpoints can be tried with a JWT.
    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Paste the token returned by /api/auth/login (without the 'Bearer ' prefix)."
    });
    options.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
            },
            Array.Empty<string>()
        }
    });
});

var app = builder.Build();

// Make sure the Driver/Owner/Admin roles exist. A failure (e.g. database not reachable yet) is only logged;
// registration still creates a missing role as a fallback.
await using (var scope = app.Services.CreateAsyncScope())
{
    try
    {
        await RoleSeeder.SeedAsync(scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>());
    }
    catch (Exception ex)
    {
        app.Logger.LogWarning(ex, "Could not seed roles at startup.");
    }
}

// Central error handling: business exceptions become 400/401/403/404/409, anything else a generic 500.
// Internal exception details are only written to the log, never to the response.
app.UseExceptionHandler(errorApp =>
{
    errorApp.Run(async context =>
    {
        var exception = context.Features.Get<IExceptionHandlerFeature>()?.Error;

        switch (exception)
        {
            case ValidationFailedException v:
                context.Response.StatusCode = StatusCodes.Status400BadRequest;
                await context.Response.WriteAsJsonAsync(new { error = v.Message, code = v.Code, errors = v.Errors });
                return;
            case UnauthorizedAppException u:
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await context.Response.WriteAsJsonAsync(new { error = u.Message });
                return;
            case ForbiddenException f:
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                await context.Response.WriteAsJsonAsync(new { error = f.Message, code = f.Code });
                return;
            case NotFoundException n:
                context.Response.StatusCode = StatusCodes.Status404NotFound;
                await context.Response.WriteAsJsonAsync(new { error = n.Message });
                return;
            case ConflictException c:
                context.Response.StatusCode = StatusCodes.Status409Conflict;
                await context.Response.WriteAsJsonAsync(new { error = c.Message, code = c.Code });
                return;
        }

        var logger = context.RequestServices.GetRequiredService<ILogger<Program>>();
        logger.LogError(exception, "Unhandled exception");

        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        await context.Response.WriteAsJsonAsync(new { error = "An unexpected error occurred." });
    });
});

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

// Development helper: dotnet run --project ParkingShare.API -- --seed-demo
// Applies pending migrations, then adds the labelled demonstration data. Never runs at normal startup.
if (args.Contains("--seed-demo"))
{
    await using var seedScope = app.Services.CreateAsyncScope();
    if (app.Environment.IsDevelopment())
        await seedScope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Database.MigrateAsync();

    var seeded = await DemoDataSeeder.SeedAsync(
        seedScope.ServiceProvider, builder.Configuration["Demo:Password"], app.Environment.IsDevelopment());

    Console.WriteLine($"Demo data ready: {seeded.SpacesCreated} parking space(s) and {seeded.ReservationsCreated} reservation(s) added.");
    Console.WriteLine($"  Owner : {seeded.OwnerEmail}");
    Console.WriteLine($"  Driver: {seeded.DriverEmail}");
    if (seeded.Password is not null)
        Console.WriteLine($"  Password{(seeded.PasswordWasGenerated ? " (generated, shown only now)" : "")}: {seeded.Password}");
    else
        Console.WriteLine("  The accounts already existed; their password is unchanged.");
    return;
}

app.Run();

// Makes Program visible to the test project.
public partial class Program { }
