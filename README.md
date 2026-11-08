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

Apply the migration:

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

## Test
    cd backend
    dotnet test
