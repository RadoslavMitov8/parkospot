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

Frontend (http://localhost:5173, API address in `frontend/.env`, see `frontend/.env.example`; routes, token storage, time zone handling and the browser check `npm run e2e` are described in `frontend/README.md`):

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

| GET | `/api/parking-spaces/{id}/availability` | public (inactive space: owner/admin only) |
| POST / PUT / DELETE | `/api/parking-spaces/{id}/availability[/{scheduleId}]` | own space (Owner) or Admin |
| POST | `/api/reservations/check-availability`, `/api/reservations/quote` | public |
| POST | `/api/reservations` | any signed-in user (not for their own space) |
| GET | `/api/reservations/{id}` | the driver, the space owner, or Admin |
| GET | `/api/reservations/my` | any signed-in user |
| GET | `/api/reservations/owner` | Owner, Admin (reservations of their own spaces) |
| POST | `/api/reservations/{id}/cancel` | the driver, the space owner, or Admin |

Admin accounts cannot be registered through the API.

### Reservation rules
- **Lifecycle:** a created reservation is `Confirmed` immediately (no approval step, no payments). `Cancelled` keeps the row for history. Only `Pending`/`Confirmed` block a time slot; cancelled ones never do.
- **Cancellation:** allowed only before the reservation starts (409 afterwards or if already cancelled).
- **Overlap:** half-open intervals `[start, end)`: a booking ending at 12:00 does not conflict with one starting at 12:00. Conflict test: `existing.Start < new.End AND existing.End > new.Start`.
- **Duration:** 30 minutes to 7 days; start must be in the future.
- **Price:** calculated only on the server: `hourlyPrice × exact duration in hours`, `decimal`, rounded to 2 places (half away from zero), e.g. 4.00 × 2h30m = 10.00. The total is stored on the reservation, so later price changes do not affect it. Prices sent by the client are ignored.
- **Availability changes / deactivation:** an availability period cannot be removed or shrunk, and a space cannot be deactivated, while upcoming active reservations would be affected (409, code `ExistingReservations`). Cancel those reservations first.
- **Privacy:** reservation responses show the driver only as first name + last initial.

### Date and time policy
- Reservation times are **UTC** in the database and in all responses (`...Z`).
- Requests must use ISO 8601 **with `Z` or an offset** (`2030-06-03T10:00:00Z`, `2030-06-03T13:00:00+03:00`). A timestamp without an offset is rejected with 400; the server never guesses a time zone.
- Weekly availability (`dayOfWeek`, `"HH:mm"`, `"24:00"` allowed for end of day) is **local Europe/Sofia wall-clock time**, including daylight saving time. The server converts a requested UTC period to Sofia time to check it. The availability response includes `"timeZone": "Europe/Sofia"`. Frontend: send `date.toISOString()` and display times with `Intl.DateTimeFormat(..., { timeZone: "Europe/Sofia" })`.

### Concurrency strategy
Two requests must never book overlapping time on the same space, even on several backend instances. Creating a reservation (and editing availability or deactivating a space) runs inside `SpaceLocking.RunAsync`:
1. a **SERIALIZABLE transaction** is started;
2. the parking space row is locked with `UPDLOCK`; a second request for the same space waits here;
3. availability and overlaps are re-checked and the reservation is inserted;
4. commit releases the lock; the waiting request now sees the new row and gets **409 Conflict**.

The lock lives in SQL Server, so it also works across processes. A deadlock victim (SQL error 1205) is retried up to 3 times. Verified against real SQL Server: 12 simultaneous identical requests produce exactly 1 reservation (see the test section); with the locking removed the same test creates 12.

## Test
    cd backend
    dotnet test


Tests that start the API use the EF Core in-memory provider. The tests marked as real SQL Server tests (including the concurrency tests) are skipped unless `PARKINGSHARE_TEST_SQL` is set to a connection string of a **throw-away** database. That database is created by applying the migrations and **deleted afterwards**, so never point it at the development database:

    $env:PARKINGSHARE_TEST_SQL = "Server=127.0.0.1,1433;Database=ParkingShare_IntegrationTests;User Id=sa;Password=<YOUR_PASSWORD>;TrustServerCertificate=True"
    dotnet test
