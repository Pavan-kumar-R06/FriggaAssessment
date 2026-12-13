# UrbanRide

UrbanRide is a full-stack carpooling and urban mobility application. Drivers can publish rides and manage vehicles; passengers can
find and book rides, including multi-ride journeys. Administrators can verify vehicles, manage users and private networks, and monitor
service activity.

> **Assessment note:** This repository contains the UrbanRide assessment project. See [What to review](#what-to-review) for the main
> implementation areas, test command, and known limitations.

## At a glance

| Area | Stack |
| --- | --- |
| Frontend | React 18, Vite 5 |
| Backend | Node.js 18+, Express 4 |
| Database | MongoDB with Mongoose 8 |
| Authentication | JWT sessions, bcrypt password hashing |
| Testing | Jest, Supertest, mongodb-memory-server |
| Hosting | Vercel (frontend and serverless API), MongoDB Atlas |

## Main capabilities

- Register and sign in as a passenger or driver; administrator access is configured separately.
- Find rides on a Bengaluru map, book seats, join waitlists, and plan multi-ride journeys.
- Share ride location with passengers and a revocable public tracking link.
- Use a wallet with simulated top-ups, fare holds, payments, refunds, and driver earnings.
- Chat about a ride using WebSockets on a long-running host, or HTTP polling on Vercel.
- Manage vehicles, verification, maintenance, private networks, disruptions, and operational analytics.

Payments and ride timing are simulated for this assessment. See [Known limitations](#known-limitations).

## Project structure

```text
UrbanRide-assessment/
├── api/[...path].js       Vercel serverless entry point
├── client/                React + Vite frontend
│   └── src/
│       ├── components/    Shared UI and feature components
│       ├── pages/         User, admin, and tracking screens
│       ├── state/         Application context
│       └── lib/           API, socket, formatting, and graph helpers
├── docs/                  Deployment guide and Code0 activity log
├── middleware/            Authentication, journey guard, error handling
├── models/                Mongoose data models
├── routes/                Express API route modules
├── services/              Business logic
├── tests/                 API and service tests
├── server.js              Express app and local Node server
├── vercel.json            Vercel build, function, and SPA routing
└── package.json           Backend scripts and dependencies
```

## Run locally

### Requirements

- Node.js 18 or newer and npm
- MongoDB locally, or a MongoDB Atlas connection string

### Install and configure

Run these commands from the repository root in PowerShell:

```powershell
npm install
npm --prefix client ci
Copy-Item .env.example .env
```

Edit `.env` and set at minimum:

| Variable | Required | Description |
| --- | --- | --- |
| `MONGO_URI` | Yes | MongoDB connection string |
| `JWT_SECRET` | For production | Random secret of at least 32 characters |
| `ADMIN_EMAIL` | Optional | Email for the admin account created on first database connection |
| `ADMIN_PASSWORD` | Optional | Admin password; at least 12 characters when configured |
| `ADMIN_NAME` | No | Optional admin display name |
| `TOMTOM_API_KEY` | No | Optional live traffic data key |

Generate a suitable JWT secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Do not commit `.env`; `.gitignore` excludes it. The `.env.example` file contains placeholders only.

### Start the app

For development, use two terminals from the repository root:

```powershell
npm run dev
npm run dev:client
```

Open `http://localhost:5173`. The Vite development server proxies API and WebSocket requests to the backend on port 5000.

To build the frontend and serve it from the Express app instead:

```powershell
npm run build
npm start
```

Then open `http://localhost:5000`.

## Tests and build

```powershell
npm test
npm run build
```

The test suite covers authentication, API errors, rides, bookings, wallet flows, and selected business logic. Three cases in
`tests/rides-and-bookings.test.js` remain marked `it.todo`; the frontend currently has no automated test suite.

## Deploy to Vercel

The repository is configured for a Vercel deployment from its **root directory**. The build is `npm run build`, the static output is
`client/dist`, and `api/[...path].js` serves the Express API. First create a MongoDB Atlas database and allow Vercel's changing
outbound IPs in Atlas Network Access (commonly `0.0.0.0/0`; use a least-privilege database user).

### Push this project to GitHub

The assessment repository is `https://github.com/Pavan-kumar-R06/FriggaAssessment`. From the project root, run:

```powershell
git init -b main
git add .
git status --short
git commit -m "Prepare UrbanRide assessment deployment"
git remote add origin https://github.com/Pavan-kumar-R06/FriggaAssessment.git
git push -u origin main
```

Before committing, check `git status --short` and confirm `.env` and `node_modules` are not listed. GitHub may ask you to sign in
through Git Credential Manager. If this folder already has a Git repository, do not run `git init`; inspect `git remote -v` and add or
update `origin` only if needed. If the remote has commits already, pull/reconcile them rather than force-pushing.

### Create the Vercel project

1. Sign in at [Vercel](https://vercel.com) and choose **Add New > Project**.
2. Import `Pavan-kumar-R06/FriggaAssessment`.
3. Keep the **Root Directory** as `./` (repository root). The checked-in `vercel.json` supplies the build and output settings; do not
   set the root to `client`.
4. Add the environment variables below for **Production** (and Preview if you want preview deployments):

   | Variable | Value |
   | --- | --- |
   | `MONGO_URI` | MongoDB Atlas URI for the UrbanRide database |
   | `JWT_SECRET` | A unique random value of at least 32 characters |
   | `ADMIN_EMAIL` | Admin login email |
   | `ADMIN_PASSWORD` | Admin password of at least 12 characters |
   | `ADMIN_NAME` | Optional admin display name |
   | `TOMTOM_API_KEY` | Optional; omit to use simulated traffic |

5. Click **Deploy**. After deployment, open `https://<your-project>.vercel.app/api/status`. A working database returns
   `{"status":"connected","readyState":1}`.
6. Open the deployed site and sign in using the configured admin credentials via **Admin Portal**.

When changing Vercel environment variables, create a new deployment for the changes to take effect. For expanded Atlas setup and
troubleshooting, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Code0 use in this assessment

Code0 was used as an AI coding assistant during this OA assessment. Review the submitted changes and record the actual prompts,
contributions, affected files, and verification in [docs/CODE0_LOG.md](docs/CODE0_LOG.md); the log should reflect work that was
really performed.

## What to review

- `routes/` and `services/`: API behavior and server-side business rules.
- `middleware/`: authentication, authorization, and error responses.
- `tests/`: automated API and service checks (`npm test`).
- `vercel.json`, `api/[...path].js`, and `docs/DEPLOYMENT.md`: hosting configuration and deployment steps.
- `docs/CODE0_LOG.md`: record only Code0 activities actually performed and verified; do not claim generated work that was not reviewed.

## Known limitations

- Wallet top-ups are simulated; no payment provider is integrated.
- Ride timing is simulated and the map is a fixed Bengaluru graph.
- Vercel serverless functions cannot keep WebSocket connections open, so ride chat falls back to polling.
- Traffic data is simulated unless `TOMTOM_API_KEY` is configured.
- The frontend has no automated tests; manually verify key user and admin flows before a demonstration.
