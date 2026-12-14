# UrbanRide 🚘
### Smart Urban Mobility & Multi-Modal Carpool Coordination Platform

**Making everyday urban commuting smarter, more connected, and more sustainable.**

<p align="center">
  <strong>Live Application:</strong> https://frigga-assessment-fkml.vercel.app/
</p>

---

## 🌐 Overview

UrbanRide is a full-stack, multi-modal urban mobility and carpool coordination platform designed to improve everyday commuting in Bengaluru.

The platform connects passengers and drivers through a unified ride-sharing ecosystem where users can discover available rides, coordinate journeys, share travel costs, and manage their trips.

Unlike a conventional ride-booking application, UrbanRide supports multiple private vehicle types, alternative journey planning, commuter networks, wallet management, public trip tracking, and administrative operations within a single platform.

The goal is to make better use of available vehicle capacity while providing commuters with a convenient and organized way to travel.

## ✨ Key Features

### 1. Multi-Modal Ride Management

UrbanRide supports three private transportation modes:

- 🚗 Car
- 🛵 Scooty
- 🏍️ Bike

**Features:**
- Drivers can publish and manage rides.
- Passengers can search for rides based on their journey.
- Vehicle and driver verification workflows.
- Seat availability and booking management.
- Fare estimation and shared travel costs.
- Ride cancellation and booking management.

### 2. Multi-Journey Planning

A commuter may not always find a single ride that covers the entire destination.

UrbanRide addresses this through multi-journey planning.

- Supports journeys involving multiple ride segments.
- Helps users plan alternative connections when a direct ride is unavailable.
- Supports hub-based route coordination.
- Provides journey-level planning instead of limiting users to a single ride.

### 3. Smart Ride Discovery and Booking

- Hub-based ride search.
- Available ride discovery.
- Fare estimates.
- Seat booking.
- Waitlist management.
- Booking and cancellation workflows.

### 4. Wallet and Financial Management

A dedicated wallet module helps users understand their ride-related transactions.

- Wallet balance and transaction summaries.
- Fare settlement.
- Cancellation and refund handling.
- Transaction history.
- Downloadable CSV account statements.
- Date-range-based transaction reporting.

**Note:** Wallet payments are simulated and do not represent real-money payment processing.

### 5. Driver and Vehicle Verification

To support organized ride-sharing operations:

- Driver and vehicle verification workflows.
- Vehicle management.
- Administrative verification operations.
- Role-protected administrative functionality.

### 6. Private Commuter Networks

UrbanRide supports private commuter communities.

- Create and manage commuter networks.
- Network-only ride availability.
- Access to rides within relevant networks.
- Network-based commuting coordination.

### 7. Trip Tracking and Communication

- Public trip-tracking links.
- Revocable tracking access.
- Ride-related chat.
- Trip coordination between participants.
- Polling-based chat communication in the deployed Vercel environment.

### 8. Saved Routes

Users can save frequently used routes for convenient access.

- Create saved route templates.
- Validate selected hubs.
- Prevent duplicate saved routes.
- Limit each account to ten saved routes.
- Owner-specific route management and deletion.

### 9. Disruption Management

- Disruption notices for commuters.
- Ride and journey coordination in response to reported disruptions.

### 10. Impact Analytics

UrbanRide provides personal and administrator-level travel impact summaries.

- Completed journey summaries.
- Personal commuting impact reports.
- Administrator-level impact summaries.
- Estimated CO₂ savings reporting.

**Impact calculation:** The application uses an assumed factor of `0.12 kg CO₂ per passenger-kilometre`. These values are estimates, not measured emissions or independently verified environmental savings.

### 11. Administrator Dashboard

Administrative functionality supports platform-level operations.

- Role-protected administrator access.
- Driver and vehicle verification.
- Platform management operations.
- User and administrator impact summaries.
- Administrative monitoring and management workflows.

---

## 🏗️ System Architecture

UrbanRide follows a modular MERN architecture, separating the frontend, backend API, business logic, database models, and middleware.

### Architecture Overview

```mermaid
flowchart TD
    U[Commuters / Drivers / Admins]
    FE[React 18 + Vite Frontend]
    API[Express.js REST API]
    AUTH[JWT Authentication Middleware]
    ROUTES[Route Controllers]
    SERVICES[Business Logic Services]
    MODELS[Mongoose Models]
    DB[(MongoDB Database)]

    U --> FE
    FE -->|HTTP Requests| API
    API --> AUTH
    AUTH --> ROUTES
    ROUTES --> SERVICES
    SERVICES --> MODELS
    MODELS --> DB
    DB --> MODELS
    MODELS --> SERVICES
    SERVICES --> ROUTES
    ROUTES --> API
    API --> FE
```

### Architecture Components

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React 18 | User interface and application workflows |
| Build tooling | Vite | Frontend development and production builds |
| Backend | Node.js | Server-side application runtime |
| API | Express.js | REST endpoints and request handling |
| Authentication | JWT | Authentication and protected access |
| Database | MongoDB | Persistent application data |
| ODM | Mongoose | Database models and data operations |
| Deployment | Vercel | Frontend and backend hosting |

### Backend Design

The backend follows a modular organization to keep application responsibilities separated.

- **Routes:** API endpoint definitions and request handling.
- **Middleware:** Authentication, authorization, and error handling.
- **Models:** MongoDB schemas and database interactions.
- **Services:** Reusable business logic and shared operations.
- **Tests:** Automated verification of important application workflows.

---

## 📂 Project Structure

```text
UrbanRide/
│
├── api/                    # Deployment API entry points
│
├── client/                 # React + Vite frontend
│
├── docs/                   # Deployment and project documentation
│
├── middleware/             # Authentication and error handling
│
├── models/                 # MongoDB / Mongoose models
│
├── routes/                 # Express API routes
│
├── services/               # Shared business logic
│
├── tests/                  # Automated test suites
│
├── .env.example            # Environment variable template
├── .gitignore
├── package.json
├── package-lock.json
├── README.md
├── server.js               # Express application entry point
└── vercel.json             # Vercel deployment configuration
```

---

## 🔐 Authentication and Security

Security and access control are important parts of the UrbanRide architecture.

- JWT-based authentication.
- Protected API endpoints.
- Role-based administrator authorization.
- Separation of regular-user and administrator permissions.
- Owner-scoped operations for user-specific resources.
- Input validation and error handling.
- Environment-based configuration for sensitive values.
- Credential management and rotation documentation.

Administrator-only routes are designed to validate both the JWT and the user's administrative role.

The automated authorization tests cover:

1. Missing authentication token.
2. Invalid authentication token.
3. Valid regular-user token.
4. Valid administrator token.

No production administrator credentials or database secrets are published in the repository.

---

## ⚙️ Engineering Highlights

Beyond the primary application features, UrbanRide includes several implementation-focused improvements.

| Engineering area | Implementation |
|---|---|
| Fare calculation | Shared pricing logic between estimates and booking charges |
| Saved routes | Hub validation, duplicate prevention, account limits, ownership checks |
| Wallet reporting | Per-account aggregation and date-filtered CSV export |
| CSV generation | Correct escaping of transaction notes and download headers |
| Impact analytics | User and administrator summaries using a defined estimation factor |
| Authentication | JWT-based role authorization |
| Database operations | MongoDB persistence through Mongoose |
| Demo-data safety | Synthetic data tooling restricted to local/test databases |

---

## 🧪 Testing and Quality Assurance

UrbanRide includes automated tests and production-build verification.

### Important testing scenarios

- Authentication and authorization.
- Administrator-only route protection.
- Saved-route validation and duplicate prevention.
- Saved-route ownership and account limits.
- Wallet transaction calculations.
- Date-range filtering.
- CSV formatting and escaping.
- Fare estimate consistency with booking charges.
- Impact calculations and cancelled-booking exclusion.

### Run project checks

```bash
npm test
```

Run the production build:

```bash
npm run build
```

These checks help validate important application logic and ensure that the frontend can be built for deployment.

---

## 🤖 AI-Assisted Development – Code0

Code0 was used as a development assistant throughout selected implementation, debugging, refactoring, and verification activities.

The objective was to use AI assistance productively while independently reviewing the resulting implementation and validating its behavior.

### Documented Code0 Activities

| Development activity | Code0 contribution | Independent verification |
|---|---|---|
| Administrator authorization | Assisted with route-guard review and authorization test implementation | Tested missing, invalid, regular-user, and administrator tokens |
| Saved routes | Assisted with model, validation, and endpoint implementation | Verified duplicate prevention, ten-route limit, invalid hubs, and ownership |
| Wallet reporting | Assisted with aggregation and CSV export implementation | Verified totals, date filters, account isolation, and CSV escaping |
| Fare estimation | Assisted with hub and fare-estimation endpoints | Checked parity with shared booking calculations |
| Impact analytics | Assisted with user and administrator summary implementation | Verified totals and exclusion of cancelled bookings |

**Development approach:** AI-generated suggestions were reviewed and tested rather than accepted blindly. The final implementation was checked against the intended application workflows.

---

## 🚀 Deployment

UrbanRide is deployed using Vercel.

| Component | Deployment |
|---|---|
| Frontend | Vercel |
| Backend API | Vercel |
| Database | MongoDB |
| Application communication | HTTP / REST APIs |

**Live Application:**  
https://frigga-assessment-fkml.vercel.app/

### Deployment Documentation

- [Deployment Guide](docs/DEPLOYMENT.md)
- [Credential Rotation Guide](docs/CREDENTIAL_ROTATION.md)

### Environment Configuration

For local development:

1. Clone the repository.
2. Install the required dependencies.
3. Configure the environment variables using the provided `.env.example` as a reference.
4. Configure the MongoDB connection.
5. Start the backend and frontend using the scripts defined in their respective `package.json` files.

Never commit actual `.env` files, database credentials, JWT secrets, or administrator passwords.

---

## ⚠️ Known Limitations and Design Decisions

Transparency about implementation decisions is important.

| Area | Current implementation |
|---|---|
| Wallet | Simulated transactions; no real-money payment gateway |
| CO₂ reporting | Estimate based on an assumed 0.12 kg CO₂/passenger-km factor |
| Chat | Polling is used in the Vercel deployment because serverless functions do not maintain persistent WebSocket connections |
| Route planning | Uses the application's configured hub-based route model rather than claiming live map-service integration |

These limitations are documented to distinguish implemented functionality from possible future enhancements.

---

## 🔮 Future Enhancements

Potential directions for extending the platform include:

- Integration with live mapping and navigation services.
- Real-time ride and chat updates.
- Secure payment gateway integration.
- More advanced route optimization.
- Improved demand and commuting analytics.
- Enhanced notification and disruption-management workflows.

---

## 💻 Technology Stack

**Frontend**
- React 18
- Vite
- JavaScript
- HTML and CSS

**Backend**
- Node.js
- Express.js
- REST APIs
- JSON Web Tokens (JWT)

**Database**
- MongoDB
- Mongoose

**Development and Deployment**
- Git and GitHub
- VS Code
- Code0
- Vercel
- Jest-based automated testing

---

## 🎯 Project Objective

UrbanRide demonstrates how a modular full-stack application can bring together ride discovery, multi-modal mobility, journey coordination, booking, wallet management, commuter networks, and administrative operations.

The project focuses on practical application development, backend architecture, database integration, secure access control, testing, and responsible AI-assisted engineering.

**UrbanRide — Better routes. Shared journeys. Smarter commuting.**