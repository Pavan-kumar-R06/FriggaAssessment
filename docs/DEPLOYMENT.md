# Deploy UrbanRide to Vercel

UrbanRide is deployed as **two Vercel projects from the same Git repository**:

| Project | Root Directory | Purpose |
| --- | --- | --- |
| API | `./` (repository root) | Express serverless function at `api/[...path].js` |
| Frontend | `client/` | React/Vite single-page application |

The browser sends API calls to the API project's origin through `VITE_API_URL`. The API allows the frontend origin and local Vite origin through `CORS_ORIGINS`.

## 1. Prepare MongoDB Atlas

1. Create an Atlas cluster and a database user with only the permissions the app needs.
2. In **Network Access**, allow connections from Vercel. Vercel does not provide a fixed outbound IP for this setup, so a broad allow-list such as `0.0.0.0/0` may be required. Protect it with a unique database password and least-privilege user.
3. Copy the Atlas driver URI and include the UrbanRide database name:

   ```text
   mongodb+srv://<user>:<password>@cluster0.example.mongodb.net/urbanride?retryWrites=true&w=majority
   ```

   URL-encode special characters in the username or password.

## 2. Create the Frontend Vercel project

1. In Vercel, import the UrbanRide Git repository as a new project.
2. Set **Root Directory** to `client/`.
3. Use the Vite framework preset, build command `npm run build`, and output directory `dist`. `client/vercel.json` also configures the SPA rewrite to `/index.html`, so direct visits such as `/track/<token>` load the app.
4. Create the project and note its stable deployment origin, for example `https://urbanride-web.vercel.app`.
5. Add this frontend environment variable:

   | Variable | Value |
   | --- | --- |
   | `VITE_API_URL` | API project origin, e.g. `https://urbanride-api.vercel.app` (no trailing slash) |

   `VITE_API_URL` is embedded into the client build and is not a secret. The public tracking page also uses this origin, so a shared link opened at the frontend domain calls the separate API project.

## 3. Create and configure the API Vercel project

1. Import the same Git repository as a second Vercel project.
2. Set **Root Directory** to `./` (repository root) and framework preset to **Other**. Keep the output directory empty; Vercel detects `api/[...path].js` as a serverless function. The root `vercel.json` sets that function's maximum duration.
3. Add these environment variables to the API project for Production. Add them to Preview only when preview deployments should use a database:

   | Variable | Required | Notes |
   | --- | --- | --- |
   | `MONGO_URI` | Yes | MongoDB Atlas URI |
   | `JWT_SECRET` | Yes | Unique random value, at least 32 characters |
   | `ADMIN_EMAIL` | For admin login | New administrator email |
   | `ADMIN_PASSWORD` | For admin login | At least 12 characters; configured together with `ADMIN_EMAIL` |
   | `ADMIN_NAME` | No | Optional display name |
   | `CORS_ORIGINS` | Recommended | Comma-separated exact origins, e.g. `https://urbanride-web.vercel.app,http://localhost:5173` |
   | `TOMTOM_API_KEY` | No | Live traffic key; without it traffic data is simulated |

   Generate a JWT secret locally:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

4. Deploy the API. Visit `https://<api-project>.vercel.app/api/status`. A working connection returns `"status":"connected"`.
5. Return to the frontend project's settings and set `VITE_API_URL` to the API origin. Redeploy the frontend after changing it.
6. Confirm `CORS_ORIGINS` contains the exact deployed frontend origin. Add the exact preview origin to the Preview environment when testing Vercel previews. Do not use a permissive wildcard.
7. Test admin login, a user API request, a shared tracking URL, and direct navigation to `/track/<token>`.

Vercel environment variable changes take effect after redeployment. The API uses `CORS_ORIGINS` as a comma-separated origin allow-list. When unset, it allows the current assessment frontend origin and `http://localhost:5173`.

## Local development and synthetic demo data

For local development, set `.env` to a local MongoDB URI and use `CORS_ORIGINS=http://localhost:5173`. Start the API and frontend from the repository root:

```powershell
npm run dev
npm run dev:client
```

The assessment seed command is for local/test databases only:

```powershell
npm run seed:demo
```

It rejects production/Vercel and non-loopback MongoDB targets and does not delete unrelated records. Do not point it at Atlas or any hosted deployment. Demo sign-ins and walkthrough are documented in the root [README](../README.md).

## Credential rotation

The old environment example contained credential-looking values. Replace any values already deployed or committed, not only the current file. Follow [docs/CREDENTIAL_ROTATION.md](CREDENTIAL_ROTATION.md) to rotate the Atlas database user, JWT signing secret, and administrator account.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `/api/status` reports `disconnected` or API returns `503 Database unavailable.` | Check `MONGO_URI`, its credentials/database name, and Atlas Network Access. |
| API returns `503 JWT_SECRET is not configured.` | Set `JWT_SECRET` to at least 32 characters in the API project and redeploy. |
| Admin login does not work | Confirm `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set together. The startup bootstrap creates a missing admin; it does not change an existing admin password. |
| Frontend loads but API calls fail | Check `VITE_API_URL` on the frontend project, exact `CORS_ORIGINS` on the API project, and the API deployment logs. |
| Shared tracking link shows an API error | Confirm the frontend build uses the API project's `VITE_API_URL`, and that the API is reachable. |
| Direct `/track/<token>` visit returns 404 | Confirm the frontend project root is `client/` and `client/vercel.json` SPA rewrite is deployed. |
| Vercel preview requests fail CORS | Add that exact preview origin to the API project's Preview `CORS_ORIGINS`, then redeploy. |
| Ride chat is not instant | Expected on Vercel: serverless functions do not keep WebSocket connections alive, so the client uses HTTP polling. |

## Optional: host real-time chat separately

For WebSocket chat, run the API on a long-running Node.js host with `MONGO_URI` and `JWT_SECRET`, then configure `VITE_WS_URL=wss://<your-node-host>/ws` on the frontend project. Add its frontend origin to the API CORS allow-list. This is optional; the standard Vercel deployment uses polling.
