# UrbanRide

**Live application:** [https://frigga-assessment-fkml.vercel.app/](https://frigga-assessment-fkml.vercel.app/)

UrbanRide is a deployed urban carpooling application for Bengaluru commuters. Passengers can find and book shared rides, plan multi-vehicle journeys, manage wallet activity, and track trips. Drivers can publish rides and manage vehicles, while administrators have tools for verification and platform operations.

## What the application offers

- Account sign-in and registration, with role-protected administrator access.
- Hub-based ride search, fare estimates, seat booking, waitlists, and multi-leg journeys.
- Driver and vehicle verification, private commuter networks, network-only rides, and disruption notices.
- Wallet summaries, fare settlement, cancellations/refunds, and downloadable CSV statements.
- Saved routes, public revocable trip-tracking links, and ride chat.
- Personal and administrator impact summaries.

**Important:** Wallet payments are simulated. CO₂ impact is an estimate using an assumed factor of `0.12 kg CO₂ per passenger-kilometre`, not measured emissions data. Chat uses polling on Vercel because serverless functions do not keep WebSocket connections alive.

## Using the deployed application

Open the live application link above. Use the sign-in or account registration options on the page. Administrator access is restricted; credentials are not published in this repository. Contact the project owner through a private channel if assessment access is required.

## Technologies and architecture

The frontend is a React 18/Vite single-page application hosted on Vercel. It calls a separate Express/Node.js API hosted on Vercel; the API uses MongoDB/Mongoose for persistence and JWTs for authentication. The repository is organized into `client/` for the web app, `routes/` for HTTP endpoints, `services/` for shared business logic, `models/` for MongoDB documents, and `middleware/` for authentication and error handling.

## Assessment highlights

- **Saved routes:** authenticated route templates with hub validation, duplicate prevention, a per-account limit, and owner-only deletion.
- **Wallet reporting:** per-account transaction summaries and CSV export with date-range validation and correctly escaped notes.
- **Fare estimates:** shared pricing logic to keep estimates aligned with booking charges.
- **Impact reporting:** completed-journey summaries for users and administrators, with the CO₂ result clearly treated as an estimate.
- **Demo-data safety:** synthetic data tooling is restricted to local/test databases; it is not used to populate the deployed application.

## Code0 development experience

Code0 was used for focused implementation and verification work:

| Task | Contribution | Evidence |
| --- | --- | --- |
| Administrator authorization | Audited the route guards and added JWT-role regression coverage for missing, invalid, user, and admin tokens. | Covered by the Jest suite. |
| Saved routes | Added the model, hub validation, list/create/delete endpoints, duplicate/limit rules, and owner-scoped deletion. | Tests cover duplicate routes, the ten-route limit, invalid hubs, ownership, and authentication. |
| Wallet reporting | Added date-filtered per-user aggregation and CSV export with escaping and download headers. | Tests cover totals, date filters, account isolation, and CSV escaping. |
| Fare estimates | Added hub and estimate endpoints using the shared booking fare calculation. | Tests verify fare parity and invalid-input handling. |
| Impact summaries | Added user and admin totals with the named CO₂ estimate factor. | Tests verify exact totals and exclude cancelled bookings. |

The repository's automated checks are `npm test` and `npm run build`. Deployment configuration and credential rotation notes are available in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and [docs/CREDENTIAL_ROTATION.md](docs/CREDENTIAL_ROTATION.md).
