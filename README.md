# ParkingShare

**Official diploma topic (Bulgarian):** „Уеб платформа за споделено използване и резервиране на паркоместа“
**English:** Web platform for shared use and reservation of parking spaces.

ParkingShare connects drivers who look for parking with owners of free parking spaces. Owners publish a space, set its weekly availability and price; drivers find it, get a price quote and reserve it for an exact period. The server guarantees that two reservations for the same space never overlap.

This is a high-school diploma project (second checkpoint state). The user interface is in Bulgarian; code, comments and commits are in English.

| Parking list | Reservation quote |
|---|---|
| ![Parking list](docs/screenshots/parking-list.png) | ![Reservation quote](docs/screenshots/reservation-quote.png) |

| Owner dashboard | Mobile |
|---|---|
| ![Owner dashboard](docs/screenshots/owner-dashboard.png) | ![Mobile details](docs/screenshots/mobile-parking-details.png) |

(Screenshots show the demonstration data set, see [Demo data](#demo-data).)

## What is implemented

- **Accounts:** registration (Driver or Owner; Admin cannot be self-registered), login, current user, JWT authentication, role-based authorization (Driver, Owner, Admin).
- **Parking spaces:** public browsing of active spaces; owners create, edit, deactivate (soft delete) their own spaces; ownership is enforced on the server.
- **Weekly availability:** several periods per day, overlap and validity checks, `24:00` end of day, times in Europe/Sofia local time.
- **Reservations:** availability check and price quote, creation, cancellation (before the start), driver and owner lists. Server-side price calculation; protection against double booking with a SQL Server transaction and row lock.
- **Web application (React):** home page, search/filter/sort, space details with weekly availability and reservation form, my reservations, owner dashboard, space create/edit form, availability editor, received reservations, protected routes, session restoration, Bulgarian error messages, responsive layout.
- **Quality:** automated backend and frontend tests, a real-browser end-to-end check, Swagger API documentation.

Currency: **EUR is the only supported currency.** The database stores plain decimal amounts and the UI formats them as euro. There is no payment processing.

## Technology stack

| Part | Technology |
|---|---|
| Backend | ASP.NET Core 8 Web API (C#), Entity Framework Core 8, ASP.NET Core Identity, JWT bearer authentication, Swagger (Swashbuckle) |
| Database | Microsoft SQL Server 2022 (Docker) |
| Frontend | React 19, TypeScript, Vite, React Router, lucide-react icons |
| Tests | xUnit (backend), Vitest + Testing Library (frontend), Playwright with Chrome (browser end-to-end) |

## Architecture

    backend/
      ParkingShare.Core            entities, DTOs, service interfaces, business rules (ReservationPolicy), exceptions
      ParkingShare.Infrastructure  EF Core DbContext + migrations, services (Auth, ParkingSpace, Availability, Reservation, SpaceLocking, demo seeder)
      ParkingShare.API             controllers, Program.cs (DI, JWT, CORS, Swagger, error handling)
      ParkingShare.Tests           unit, integration (in-memory) and real SQL Server tests
      scripts/                     SQL helper for removing test records
    frontend/
      src/api  src/types  src/context  src/components  src/layouts  src/pages  src/hooks  src/utils  src/styles
      e2e/                         Playwright scripts (workflow check, screenshots)

Controllers only handle HTTP; business logic lives in services; services use EF Core asynchronously; errors are thrown as typed exceptions and mapped to HTTP status codes in one place.

## Prerequisites

- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)
- [Node.js](https://nodejs.org/) 22.12 or newer (with npm; developed with Node 24)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (for SQL Server)
- Google Chrome (only for the browser end-to-end check and screenshots)

## Quick start (fresh clone)

All commands are shown for PowerShell; on macOS/Linux replace `$env:NAME = "..."` with `export NAME="..."`.

### 1. Start SQL Server in Docker

Choose your own strong password (at least 8 characters with upper case, lower case and a digit). It is only used on your machine:

    docker run --name parkingshare-sql `
      -e "ACCEPT_EULA=Y" -e "MSSQL_SA_PASSWORD=<YOUR_STRONG_PASSWORD>" `
      -p 127.0.0.1:1433:1433 -d mcr.microsoft.com/mssql/server:2022-latest

Wait about 20 seconds for SQL Server to start. Later: `docker start parkingshare-sql` / `docker stop parkingshare-sql`.

### 2. Configure the backend (secrets are never committed)

    cd backend

    # connection string
    dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=127.0.0.1,1433;Database=ParkingShare;User Id=sa;Password=<YOUR_STRONG_PASSWORD>;TrustServerCertificate=True" --project ParkingShare.API

    # JWT signing key: any random string of at least 32 characters, for example:
    $bytes = New-Object byte[] 48
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    dotnet user-secrets set "Jwt:Key" ([Convert]::ToBase64String($bytes)) --project ParkingShare.API

Optional settings: `Jwt:Issuer`, `Jwt:Audience`, `Jwt:ExpiryMinutes` (default 120), `Cors:AllowedOrigins` (default `http://localhost:5173` and `http://127.0.0.1:5173`). Environment variables use `__` instead of `:` (for example `Jwt__Key`, `ConnectionStrings__DefaultConnection`) and override user-secrets.

### 3. Create the database (migrations)

    cd backend
    dotnet tool restore
    $env:ConnectionStrings__DefaultConnection = "Server=127.0.0.1,1433;Database=ParkingShare;User Id=sa;Password=<YOUR_STRONG_PASSWORD>;TrustServerCertificate=True"
    dotnet ef database update --project ParkingShare.Infrastructure --startup-project ParkingShare.API

(`dotnet ef` cannot read user-secrets, therefore the environment variable.) The demo data command (see "Demo data") also applies pending migrations in the Development environment.

### 4. Run the backend

    cd backend
    dotnet run --project ParkingShare.API --launch-profile http

API: <http://localhost:5138> · Swagger UI: <http://localhost:5138/swagger> (press **Authorize** and paste the token returned by `/api/auth/login`) · Health: <http://localhost:5138/api/health>

### 5. Run the frontend

    cd frontend
    npm ci
    npm run dev

Application: <http://localhost:5173>. The API address is read from `VITE_API_URL` (default `http://localhost:5138`); copy `frontend/.env.example` to `frontend/.env` to change it. The dev server port is fixed to 5173 because the backend allows exactly this origin for CORS.

### 6. (Optional) Demo data

See the next section. Without it the application starts with an empty database, and you can register and create everything yourself.

## Demo data

For the school presentation there is a repeatable, **development-only** seed. It creates a demo Owner, a demo Driver, 7 parking spaces in different parts of Sofia (different prices, weekly availability, some with several periods per day) and 3 reservations. Every description starts with „Демонстрационни данни“ — these are **not real commercial listings**. The seed goes through the normal services, so it follows the same rules as real data.

    cd backend
    # optional: choose the password of the two demo accounts (otherwise a random one is generated and printed once)
    dotnet user-secrets set "Demo:Password" "<YOUR_DEMO_PASSWORD>" --project ParkingShare.API
    dotnet run --project ParkingShare.API -- --seed-demo

- Accounts: `demo.owner@parkingshare.example` (Owner) and `demo.driver@parkingshare.example` (Driver).
- The command only works when `ASPNETCORE_ENVIRONMENT=Development` (the default for `dotnet run`), is never run at normal startup, and running it again adds nothing.
- Remove records created by automated tests (never the demo or real users): see `backend/scripts/cleanup-test-data.sql`.

### Demonstration scenario
1. Register a new Owner (or sign in as the demo Owner), create a parking space and set its weekly availability.
2. Sign out, sign in as the demo Driver, search the list, open a space, choose a period and press **Провери наличност и цена**.
3. Confirm the reservation, open **Моите резервации**.
4. Try to reserve the same period again (rejected: already taken); cancel the reservation and see that the period becomes free again.
5. Sign in as the Owner and open **Получени резервации**.

## Tests

### Backend

    cd backend
    dotnet test

This runs all tests that do not need a database server (in-memory EF Core for API tests). Four tests that talk to a real SQL Server (including the concurrent-reservation tests) are skipped. To run them, point `PARKINGSHARE_TEST_SQL` at a **throw-away** database name. The database is created from the migrations and **deleted afterwards**, so never use the development database:

    $env:PARKINGSHARE_TEST_SQL = "Server=127.0.0.1,1433;Database=ParkingShare_IntegrationTests;User Id=sa;Password=<YOUR_STRONG_PASSWORD>;TrustServerCertificate=True"
    dotnet test

### Frontend

    cd frontend
    npm ci
    npx tsc -b          # type check
    npm run lint
    npm test            # Vitest
    npm run build

(Run the frontend tests from a normal PowerShell/terminal window. A Git Bash shell started with a lower-case drive letter such as `/c/Users/...` can make Vitest fail with "failed to find the current suite".)

### Browser end-to-end check

Starts a real Chrome, uses the running backend, SQL Server and frontend, and walks through the whole workflow (register owner, create space, availability, driver reservation, conflict, cancellation, role guards, mobile layout). It creates test users with random names, which can be removed with `backend/scripts/cleanup-test-data.sql`.

    # backend and frontend must be running
    cd frontend
    npm run e2e

Documentation screenshots of the demo data (1920×1080 desktop and 390 px mobile) are created with `npm run screenshots` (needs `DEMO_PASSWORD`, optional `SCREENSHOT_DIR`; see `frontend/e2e/screenshots.mjs`). They are git-ignored by default.

## API summary

Base URL in development: `http://localhost:5138`, all routes under `/api`. Protected requests send `Authorization: Bearer <token>`. Errors are JSON `{ "error": "...", "code": "..." }` with status 400, 401, 403, 404, 409 or 500. Full documentation: Swagger UI.

| Method | Route | Access |
|---|---|---|
| POST | `/api/auth/register` (role `Driver` or `Owner`) | public |
| POST | `/api/auth/login` | public |
| GET | `/api/auth/me` | signed in |
| GET | `/api/parking-spaces` (active only) | public |
| GET | `/api/parking-spaces/{id}` | public (inactive: owner/admin only) |
| GET | `/api/parking-spaces/my` | Owner, Admin |
| POST | `/api/parking-spaces` | Owner, Admin |
| PUT | `/api/parking-spaces/{id}` | own space (Owner) or Admin |
| DELETE | `/api/parking-spaces/{id}` (deactivates) | own space (Owner) or Admin |
| GET | `/api/parking-spaces/{id}/availability` | public (inactive space: owner/admin only) |
| POST, PUT, DELETE | `/api/parking-spaces/{id}/availability[/{scheduleId}]` | own space (Owner) or Admin |
| POST | `/api/reservations/check-availability`, `/api/reservations/quote` | public |
| POST | `/api/reservations` | signed in (not for your own space) |
| GET | `/api/reservations/{id}` | the driver, the space owner or Admin |
| GET | `/api/reservations/my` | signed in |
| GET | `/api/reservations/owner` | Owner, Admin (reservations of their own spaces) |
| POST | `/api/reservations/{id}/cancel` | the driver, the space owner or Admin |

### Business rules
- **Lifecycle:** a new reservation is `Confirmed` immediately (no approval step, no payments). `Cancelled` keeps the row for history. Only `Pending`/`Confirmed` block a time slot. Cancelling is allowed only before the start.
- **Overlap:** half-open intervals `[start, end)`; a booking ending at 12:00 does not conflict with one starting at 12:00.
- **Duration:** 30 minutes to 7 days; the start must be in the future.
- **Price:** calculated only on the server: `hourlyPrice × exact duration`, `decimal`, rounded to 2 places (half away from zero), e.g. 4.00 × 2 h 30 min = 10.00 EUR. The total is stored with the reservation, so later price changes do not alter it. Prices sent by a client are ignored.
- **Safe changes:** availability periods cannot be removed/shrunk and a space cannot be deactivated while upcoming reservations would be affected (409, code `ExistingReservations`).
- **Privacy:** reservation responses show the driver only as first name and last initial.

### Date and time
- Reservation times are **UTC** in the database and in responses (`...Z`). Requests must be ISO 8601 **with `Z` or an offset**; a timestamp without an offset is rejected (400).
- Weekly availability is **Europe/Sofia local wall-clock time**, including daylight saving time. The frontend interprets the times a user types as Sofia time (not the browser's time zone) and displays all times in Sofia time.

### Concurrency (no double booking)
Creating a reservation (and editing availability or deactivating a space) runs inside `SpaceLocking.RunAsync`: a **SERIALIZABLE** SQL Server transaction locks the parking space row (`UPDLOCK`), so a second request for the same space waits, then sees the committed reservation and receives **409 Conflict**. The lock lives in the database, so it also works with several backend instances; deadlock victims are retried. Verified on real SQL Server: 12 simultaneous identical requests create exactly one reservation, and without the locking the same test creates 12.

## Security notes
- No secrets are stored in the repository: connection string, JWT key and demo password come from user-secrets or environment variables. `.env` files are git-ignored.
- Passwords are hashed by ASP.NET Core Identity. Admin accounts cannot be created through the API.
- The frontend keeps the JWT in `localStorage` (2 hour lifetime). That is simple but readable by injected scripts; a production system should use an `httpOnly` cookie (see `frontend/README.md`).

## Known limitations

- Past reservations keep the status `Confirmed` in the database (there is no background job); the UI shows them as "Минала" based on their end time.
- There is no Admin account creation and no Admin user interface; the Admin role is only recognised by the API.
- No payments, notifications, e-mail confirmation, password reset or reviews (the `Review` entity exists in the database model, but has no API or UI yet).
- No interactive map; each space has a link to OpenStreetMap using its coordinates.
- One currency (EUR) and one time zone (Europe/Sofia).
- Weekly availability only (no one-off exceptions or holidays).
- The browser end-to-end script needs Google Chrome and was tested on Windows.
- No CI pipeline and no production deployment configuration yet.

## Planned future development

Payments, an interactive map with search by distance, reviews and ratings, notifications, an Admin panel, httpOnly-cookie sessions with refresh tokens, automatic completion of past reservations, availability exceptions, and continuous integration.

## License

See [LICENSE](LICENSE).
