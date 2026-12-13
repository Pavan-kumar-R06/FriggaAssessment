# UrbanRide

UrbanRide is a full-stack urban carpooling application for Bengaluru commuters. Passengers can find and book seats on rides, join multi-vehicle journeys, track trips, and manage wallet activity. Drivers can publish rides and manage vehicles; administrators can verify accounts and oversee platform operations.

## Features

- Account registration, login, signed JWT sessions, and role-protected administrator operations.
- Hub-based ride search, fare calculation, seat booking, waitlists, and multi-vehicle journey planning.
- Driver and vehicle verification, private commuter networks, network-only rides, and route disruptions.
- Wallet top-ups for demonstration, fare holds, ride settlement, cancellations, refunds, and downloadable CSV statements.
- Public, revocable trip-tracking links and ride chat. Vercel uses HTTP polling for chat because serverless functions do not keep WebSocket connections alive.
- Saved-route API, authenticated wallet summaries, hub/fare-estimate APIs, and passenger/platform impact summaries.
- A local-only demo data seeder that creates connected synthetic examples across the application's models.

**Assessment note:** Payments and CO₂ impact are simulated/estimated. The impact response uses an assumed factor of `0.12 kg CO₂ per passenger-kilometre`; it is not measured emissions data.

## Technologies

| Area | Technologies |
| --- | --- |
| Web client | React 18, Vite 5 |
| API | Node.js 18+, Express 4 |
| Database | MongoDB, Mongoose 8 |
| Authentication | JSON Web Tokens, bcryptjs |
| Security | Helmet, CORS allow-list, login/register rate limiting |
| Tests | Jest, Supertest, mongodb-memory-server |
| Deployment | Vercel frontend and API projects; MongoDB Atlas |

## Architecture

```text
Browser
  └── React single-page app (Vite; Vercel project rooted at client/)
        ├── REST calls using VITE_API_URL ───────────────┐
        ├── public /track/<token> page ──────────────────┤
        └── optional WebSocket chat                     │
                                                        ▼
MongoDB Atlas ◀── Express API (Vercel project rooted at repository root)
                    ├── routes/       HTTP endpoints and access control
                    ├── services/     business logic, pricing, wallet, analytics
                    ├── models/       Mongoose documents
                    └── middleware/   JWT authentication and error handling
```

In local development, Vite proxies `/api` and `/ws` to Express on port 5000. In deployment, the frontend and API are separate Vercel projects. The client calls the API project using `VITE_API_URL`; the API allow-lists the frontend origin using `CORS_ORIGINS`.

## Project layout

```text
api/[...path].js       Vercel API function entry
client/                React/Vite app and its Vercel configuration
docs/                  Deployment, credential rotation, and Code0 work log
middleware/            Authentication, journey guard, error handling
models/                Mongoose models
routes/                Express API route modules
services/              Shared business logic
scripts/seed-demo.js   Local-only synthetic demo data
tests/                 API and service tests
server.js              Express app and local Node server
vercel.json            Root/API function configuration
```

## Requirements and local setup

- Node.js 18 or newer and npm.
- MongoDB running locally. The API's development default is `mongodb://127.0.0.1:27017/urbanride`.

From the repository root in PowerShell:

```powershell
npm install
npm --prefix client ci
Copy-Item .env.example .env
```

Edit `.env` for your local environment:

| Variable | Purpose |
| --- | --- |
| `MONGO_URI` | Local MongoDB connection string |
| `JWT_SECRET` | Random signing key; use at least 32 characters |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional administrator account created on first database connection; password must be at least 12 characters |
| `ADMIN_NAME` | Optional administrator display name |
| `CORS_ORIGINS` | Comma-separated API origins; local defaults are `http://localhost:5173` and the current deployed frontend |
| `TOMTOM_API_KEY` | Optional live traffic data key |

Generate a local JWT secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

`.env` is ignored by Git. `.env.example` contains placeholders only. Rotate any credentials that were previously committed; see [Credential rotation](docs/CREDENTIAL_ROTATION.md).

## Run the application

Start the API and frontend in separate terminals from the repository root:

```powershell
npm run dev
npm run dev:client
```

Open `http://localhost:5173`. Vite proxies API and WebSocket requests to `http://localhost:5000`.

To build the frontend and serve it locally from Express:

```powershell
npm run build
npm start
```

Open `http://localhost:5000`.

## Seed a local demonstration database

Start local MongoDB, ensure `.env` points to it, then run:

```powershell
npm run seed:demo
```

The command is idempotent and only accepts a loopback `mongodb://` URI. It refuses production and Vercel environments, rejects hosted database URIs, and does not delete unrelated records. It creates synthetic users, rides, bookings, wallet transactions, networks, messages, notifications, demand signals, incidents, disruptions, journeys, trip shares, settings, and saved routes.

Demo sign-ins:

| Portal | Email | Password |
| --- | --- | --- |
| Admin Portal | `admin@demo.example` | `UrbanRideDemo!2026` |
| Passenger | `mira@demo.example` | `DemoRide!2026` |
| Driver | `aarav@demo.example` | `DemoRide!2026` |
| Driver | `riya@demo.example` | `DemoRide!2026` |

These are local demonstration credentials, not production credentials. Do not deploy the seeded passwords or data to a hosted database.

## API examples

All routes below are under `/api` and require a valid JWT unless marked public. Administrator endpoints also require an administrator role.

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `GET /hubs` | Signed in | List city hub IDs and names |
| `GET /fare-estimate?from=ec&to=wf&rate=8&seats=2` | Signed in | Estimate route distance, fare, and fee using booking pricing logic |
| `GET /saved-routes`, `POST /saved-routes`, `DELETE /saved-routes/:id` | Signed in | Manage up to ten saved route templates per account |
| `GET /wallet/summary?from=2026-01-01&to=2026-12-31` | Signed in | Transaction-type totals and money in/out for the current user's ledger |
| `GET /wallet/statement.csv` | Signed in | Download the current user's CSV statement; optional `from` and `to` date filters |
| `GET /impact` | Signed in | Completed-booking, distance, spending, and estimated CO₂ summary for the current user |
| `GET /analytics/impact` | Admin | Corresponding platform-wide impact estimate |
| `GET /track/:token` | Public secret link | Read-only trip tracking |

Date filters require real `YYYY-MM-DD` dates in ascending order and are limited to 366 days. Saved routes require distinct known hubs; duplicate hub pairs return `409`, and a user can save at most ten. The impact API excludes cancelled/rejected bookings and returns passenger-kilometres and an estimated CO₂ value using `0.12 kg per passenger-kilometre`.

## Tests and production build

```powershell
npm test
npm run build
```

The Jest suite covers authorization, validation, bookings, wallet settlement and reporting, saved routes, fare-estimate parity, impact calculations, and local demo-seed safety/idempotence. The client does not currently have a separate browser automation suite.

## Short demonstration walkthrough

1. Run the local seed command and start both local processes.
2. Sign into Admin Portal to review the synthetic commuter network, vehicles, rides, and operational data.
3. Sign in as `mira@demo.example` to review the ride booking, wallet, network, and tracking scenarios. Try the documented hubs, fare-estimate, wallet CSV, and impact endpoints with the user's JWT using an API client.
4. Open a shared `/track/<token>` link directly to demonstrate the tracking page and SPA fallback.

No screenshots are currently committed. This walkthrough provides a repeatable demonstration from the synthetic local dataset.

## AI development experience (Code0)

Code0 was used for specific implementation and verification tasks. These examples describe work completed in this repository:

| Task | Code0 contribution | Verification |
| --- | --- | --- |
| Protect administrator APIs | Audited route mounts and added a JWT-role access regression test for missing, invalid, user, and admin tokens. | `npm test` passed with admin-route cases. |
| Add Saved routes | Added the Mongoose model, hub validation, authenticated list/create/delete endpoints, duplicate/limit rules, and owner-only deletion. | `npm test` covers duplicates, ten-route limit, invalid hubs, ownership, and authentication. |
| Add wallet reporting | Added date-filtered per-user transaction aggregation and CSV export with escaped notes and download headers. | `npm test` covers totals, date filters, account isolation, and CSV escaping. |
| Match fare estimates to bookings | Added hubs and fare-estimate endpoints and extracted the shared fare calculation used by bookings. | `npm test` verifies exact estimate-to-booking fare parity and validation. |
| Add impact summaries | Added user and admin impact endpoints with a named `0.12 kg/passenger-kilometre` estimate factor. | `npm test` verifies exact completed-booking totals and cancelled-booking exclusion. |

See [docs/CODE0_LOG.md](docs/CODE0_LOG.md) for the affected files and verification evidence. Review and understand generated changes before presenting them.

## Deployment

UrbanRide uses two Vercel projects from the same Git repository. Follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for project roots, environment variables, API/CORS wiring, credential rotation, and smoke checks.

## Known limitations

- Wallet top-ups are simulated; no payment provider is integrated.
- The city map and traffic data are synthetic unless a TomTom key is configured; ride timing is simulated.
- CO₂ avoided is an estimate based on an assumed factor, not an independently measured environmental outcome.
- Vercel serverless functions do not keep WebSocket connections alive, so chat uses polling there.
- Run `npm test` and manually exercise the assessment demo flows before a presentation.
