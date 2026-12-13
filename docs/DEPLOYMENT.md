# Deploy UrbanRide to Vercel

The repository root is the Vercel project root. `vercel.json` builds the frontend with `npm run build`, publishes `client/dist`, and
routes `/api/*` to the Express function in `api/[...path].js`. Keep the project root at `./`; do not set it to `client`.

## 1. Create a MongoDB Atlas database

1. Create an Atlas cluster and a database user with only the permissions the app needs.
2. In **Network Access**, allow connections from Vercel. Vercel does not provide a fixed outbound IP for this setup, so a broad
   allow-list such as `0.0.0.0/0` may be required. Protect access with a unique, strong database password and least-privilege user.
3. Copy the Atlas driver connection string and include the database name, for example:

   ```text
   mongodb+srv://<user>:<password>@cluster0.example.mongodb.net/urbanride?retryWrites=true&w=majority
   ```

   URL-encode special characters in the username or password.

## 2. Push the project to GitHub

The requested remote is `https://github.com/Pavan-kumar-R06/FriggaAssessment`. Run these commands from the repository root in
PowerShell if the local folder is not already a Git repository:

```powershell
git init -b main
git add .
git status --short
git commit -m "Prepare UrbanRide assessment deployment"
git remote add origin https://github.com/Pavan-kumar-R06/FriggaAssessment.git
git push -u origin main
```

Confirm `.env` and `node_modules` are not staged. `.gitignore` excludes both. Authenticate with Git Credential Manager if prompted.
If the GitHub repository already has commits, reconcile those commits instead of force-pushing.

## 3. Import and configure Vercel

1. In Vercel, select **Add New > Project** and import `Pavan-kumar-R06/FriggaAssessment`.
2. Set **Root Directory** to `./` (the repository root). Keep the framework preset as **Other**; `vercel.json` supplies the build
   command and output directory.
3. Add these environment variables for Production. Add them to Preview too if preview deployments need a working database:

   | Variable | Required | Notes |
   | --- | --- | --- |
   | `MONGO_URI` | Yes | Atlas URI from step 1 |
   | `JWT_SECRET` | Yes | Unique random value, at least 32 characters |
   | `ADMIN_EMAIL` | For admin login | Admin account email |
   | `ADMIN_PASSWORD` | For admin login | At least 12 characters; configure together with `ADMIN_EMAIL` |
   | `ADMIN_NAME` | No | Optional display name |
   | `TOMTOM_API_KEY` | No | Live traffic data; without it the app uses a simulation |

   Generate a JWT secret locally with:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

4. Deploy. The build runs `npm run build`, which installs the client dependencies from its lockfile and builds the Vite app.
5. After deployment, visit `https://<your-project>.vercel.app/api/status`. The database is ready when the response contains
   `"status":"connected"`.
6. Open the site and sign in through **Admin Portal** using the configured admin email and password.

Changing Vercel environment variables does not update an existing deployment. Redeploy after changing them.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `/api/status` reports `disconnected`, or an API request returns `503 Database unavailable.` | Check `MONGO_URI`, its credentials/database name, and Atlas Network Access. |
| API returns `503 JWT_SECRET is not configured.` | Set `JWT_SECRET` to at least 32 characters and redeploy. |
| Admin login does not work | Confirm `ADMIN_EMAIL` and `ADMIN_PASSWORD` are both set, and the password has at least 12 characters. The account is created on first successful database connection. |
| The site loads but API calls fail | Check the Vercel deployment logs, confirm the Vercel root is `./`, and verify `MONGO_URI`. |
| Ride chat is not instant | Expected on Vercel: WebSocket connections are not kept alive by serverless functions, so the client falls back to HTTP polling. |

## Optional: host real-time chat separately

For WebSocket chat, run the same project on a long-running Node.js host. Configure it with `MONGO_URI` and `JWT_SECRET`, then set
`VITE_WS_URL=wss://<your-node-host>/ws` in Vercel and redeploy the frontend. This is optional; the default Vercel deployment works
with polling.
