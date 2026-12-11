# ParkingShare - frontend

React 19 + TypeScript + Vite single-page application. The interface is in Bulgarian; code, identifiers and commits are in English.

## Run

    npm install
    npm run dev          # http://localhost:5173 (port is fixed: the backend allows this origin for CORS)

The backend must be running (see the root README). Configuration is in `.env` (copy `.env.example`):

| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_URL` | `http://localhost:5138` | Base URL of the ASP.NET Core API |

If the frontend is served from another origin, add it to `Cors:AllowedOrigins` in the backend configuration.

## Scripts

| Command | What it does |
|---|---|
| `npm run build` | Type-check (`tsc -b`) and production build into `dist/` |
| `npm run lint` | oxlint |
| `npm test` | Vitest unit and component tests (mocked `fetch`, no server needed) |
| `npm run e2e` | Real-browser workflow check with Playwright + installed Chrome. Needs the backend, SQL Server and `npm run dev` running. Writes screenshots to `e2e/screenshots/` |

## Structure

    src/
      api/          fetch client (client.ts) + one small module per backend area
      types/        TypeScript shapes of the backend DTOs
      context/      AuthProvider (session, login, register, logout) and useAuth
      components/   reusable UI: forms, alerts, dialog, ProtectedRoute, ReservationForm, ReservationList ...
      layouts/      MainLayout (navbar, footer) and OwnerLayout
      pages/        one file per route
      hooks/        useApiData (load + reload)
      utils/        date/time, Bulgarian error texts, validation, formatting
      styles/       main.css (design tokens + components)

## Routes

| Route | Access |
|---|---|
| `/`, `/parking`, `/parking/:id`, `/login`, `/register` | public |
| `/reservations` | signed in (reservations I made) |
| `/owner`, `/owner/reservations`, `/owner/spaces/new`, `/owner/spaces/:id/edit`, `/owner/spaces/:id/availability` | Owner or Admin |

## Authentication and token storage
The API returns a JWT on login/registration. It is stored in `localStorage` (key `parkingshare.token`) and sent as `Authorization: Bearer ...`. On page load the app asks `/api/auth/me` to restore the session; an expired token, or a 401 from any request, ends the session and shows a notice. Passwords are only sent to the API and are never stored.

**Security limitation:** JavaScript can read `localStorage`, so a cross-site-scripting (XSS) bug could expose the token. Mitigations: React escapes all text, there is no `dangerouslySetInnerHTML`, there are no third-party scripts, and the token lives only 2 hours. The safer production design is an `httpOnly`, `Secure`, `SameSite` cookie set by the backend, which would need backend changes. Role checks in the UI only hide pages; the API enforces the real authorization.

## Date and time
- The backend stores UTC and reads weekly availability as **Europe/Sofia** wall-clock time.
- Times typed in the booking form are interpreted as Sofia time (not the browser's zone) and sent as ISO 8601 UTC (`...Z`). `utils/dateTime.ts` converts using `Intl` and rejects local times that do not exist (spring clock change) or are ambiguous (autumn clock change).
- All times are displayed in Sofia time.
- The end-to-end run uses a browser set to the America/New_York time zone to prove the result does not depend on the user's zone.

## Notes
- Prices are always taken from the API (`quote` and `reservations` responses). The frontend never calculates a price.
- A quote is not a guarantee: the reservation request is validated again by the server, and conflicts are explained to the user.
- The currency is displayed as euro; the backend stores plain amounts and does not define a currency.
