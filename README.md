# ParkingShare

Web platform for sharing and reserving parking spaces (diploma project).

Structure: `backend/` (ASP.NET Core 8 Web API, EF Core, SQL Server) and `frontend/` (React + TypeScript + Vite).

## Requirements
.NET 8 SDK, Node.js + npm, SQL Server (e.g. via Docker), `dotnet-ef` tool.

## Database connection
The connection string is not stored in the repository. Set it with user-secrets:

    cd backend/ParkingShare.API
    dotnet user-secrets init
    dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=localhost,1433;Database=ParkingShare;User Id=sa;Password=<YOUR_PASSWORD>;TrustServerCertificate=True"

JWT signing key (required, at least 32 characters; also never committed):

    dotnet user-secrets set "Jwt:Key" "<a-long-random-string-of-32+-characters>"

Optional settings: `Jwt:Issuer`, `Jwt:Audience`, `Jwt:ExpiryMinutes` (default 120) and `Cors:AllowedOrigins` (default `http://localhost:5173`, `http://127.0.0.1:5173`).
Environment variable equivalents use `__`, e.g. `Jwt__Key`.

Start the database container (if it already exists): `docker start parkingshare-sql`

Apply the migrations:

    cd backend
    dotnet ef database update -p ParkingShare.Infrastructure -s ParkingShare.API

(`dotnet ef` reads the `ConnectionStrings__DefaultConnection` environment variable; set it first, e.g. `$env:ConnectionStrings__DefaultConnection = "..."` in PowerShell.)

## Run
Backend (http://localhost:5138, Swagger at /swagger):

    cd backend
    dotnet run --project ParkingShare.API --launch-profile http

Frontend (http://localhost:5173):

    cd frontend
    npm install
    npm run dev

## API
Base URL in development: `http://localhost:5138` (all routes under `/api`). Swagger UI: `/swagger` (use the **Authorize** button with the token from login).
Protected requests send `Authorization: Bearer <token>`. Errors are JSON: `{ "error": "message" }` with status 400/401/403/404/409/500.

| Method | Route | Access |
|---|---|---|
| POST | `/api/auth/register` (role `Driver` or `Owner`) | public |
| POST | `/api/auth/login` | public |
| GET | `/api/auth/me` | any signed-in user |
| GET | `/api/parking-spaces` (active only) | public |
| GET | `/api/parking-spaces/{id}` | public (inactive: owner/admin only) |
| GET | `/api/parking-spaces/my` | Owner, Admin |
| POST | `/api/parking-spaces` | Owner, Admin |
| PUT | `/api/parking-spaces/{id}` | own space (Owner) or Admin |
| DELETE | `/api/parking-spaces/{id}` (deactivates) | own space (Owner) or Admin |

Admin accounts cannot be registered through the API.

## Test
    cd backend
    dotnet test
