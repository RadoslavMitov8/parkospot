using System.Net.Http.Headers;
using Microsoft.AspNetCore.Mvc.Testing;
using System.Net.Http.Json;
using ParkingShare.Core.DTOs;

namespace ParkingShare.Tests;

public static class TestHelpers
{
    public const string Password = "Passw0rdTest";

    public static RegisterRequest NewUser(string email, string role) => new()
    {
        Email = email, Password = Password, FirstName = "Test", LastName = "User", Role = role
    };

    public static async Task<ParkingSpaceResponse> CreateSpace(HttpClient owner, decimal hourlyPrice = 4.00m)
    {
        var response = await owner.PostAsJsonAsync("/api/parking-spaces", new ParkingSpaceRequest
        {
            Title = "Test space", Address = "1 Test St, Sofia", Latitude = 42.69, Longitude = 23.32, HourlyPrice = hourlyPrice
        });
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<ParkingSpaceResponse>())!;
    }

    /// <summary>Registers a user and returns a client that sends the user's JWT.</summary>
    public static async Task<(HttpClient Client, AuthResponse Auth)> RegisterAndAuthorize(
        WebApplicationFactory<Program> factory, string email, string role)
    {
        var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/register", NewUser(email, role));
        response.EnsureSuccessStatusCode();
        var auth = (await response.Content.ReadFromJsonAsync<AuthResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        return (client, auth);
    }
}
