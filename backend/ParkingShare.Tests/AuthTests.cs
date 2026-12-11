using System.Net;
using System.Net.Http.Json;
using ParkingShare.Core.DTOs;

namespace ParkingShare.Tests;

public class AuthTests : IClassFixture<TestWebAppFactory>
{
    private readonly TestWebAppFactory _factory;

    public AuthTests(TestWebAppFactory factory) => _factory = factory;

    [Fact]
    public async Task Register_Driver_ReturnsCreatedWithTokenAndRole()
    {
        var response = await _factory.CreateClient()
            .PostAsJsonAsync("/api/auth/register", TestHelpers.NewUser("driver1@test.com", "Driver"));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var auth = (await response.Content.ReadFromJsonAsync<AuthResponse>())!;
        Assert.False(string.IsNullOrEmpty(auth.Token));
        Assert.Contains("Driver", auth.User.Roles);
    }

    [Fact]
    public async Task Register_AsAdmin_IsRejected()
    {
        var response = await _factory.CreateClient()
            .PostAsJsonAsync("/api/auth/register", TestHelpers.NewUser("hacker@test.com", "Admin"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Register_DuplicateEmail_ReturnsConflict()
    {
        var client = _factory.CreateClient();
        await client.PostAsJsonAsync("/api/auth/register", TestHelpers.NewUser("dup@test.com", "Owner"));

        var second = await client.PostAsJsonAsync("/api/auth/register", TestHelpers.NewUser("DUP@test.com", "Driver"));

        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
    }

    [Theory]
    [InlineData("not-an-email", "Passw0rdTest")]
    [InlineData("valid@test.com", "short")]
    [InlineData("valid2@test.com", "alllowercase1")]
    public async Task Register_InvalidInput_ReturnsBadRequest(string email, string password)
    {
        var request = TestHelpers.NewUser(email, "Driver");
        request.Password = password;

        var response = await _factory.CreateClient().PostAsJsonAsync("/api/auth/register", request);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Login_WithCorrectCredentials_ReturnsToken()
    {
        var client = _factory.CreateClient();
        await client.PostAsJsonAsync("/api/auth/register", TestHelpers.NewUser("login@test.com", "Driver"));

        var response = await client.PostAsJsonAsync("/api/auth/login",
            new LoginRequest { Email = "login@test.com", Password = TestHelpers.Password });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var auth = (await response.Content.ReadFromJsonAsync<AuthResponse>())!;
        Assert.False(string.IsNullOrEmpty(auth.Token));
    }

    [Theory]
    [InlineData("login2@test.com", "WrongPassw0rd")]
    [InlineData("nobody@test.com", "Passw0rdTest")]
    public async Task Login_WithInvalidCredentials_ReturnsUnauthorized(string email, string password)
    {
        var client = _factory.CreateClient();
        await client.PostAsJsonAsync("/api/auth/register", TestHelpers.NewUser("login2@test.com", "Driver"));

        var response = await client.PostAsJsonAsync("/api/auth/login",
            new LoginRequest { Email = email, Password = password });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Me_WithoutToken_ReturnsUnauthorized()
    {
        var response = await _factory.CreateClient().GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Me_WithToken_ReturnsCurrentUserWithoutSensitiveData()
    {
        var (client, auth) = await TestHelpers.RegisterAndAuthorize(_factory, "me@test.com", "Owner");

        var response = await client.GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.Contains(auth.User.Id, body);
        Assert.DoesNotContain("passwordHash", body, StringComparison.OrdinalIgnoreCase);
    }
}
