# API Line Breaker

### Break the Queue. Not the Patient's Time.

**A smart digital hospital queue management and indoor navigation prototype.**

Built by **API Devs** for **OpenVerse '26 Hackathon**.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Visit%20Project-1769E0?style=for-the-badge)](https://api-line-breaker.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-16A36A?style=for-the-badge)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)

API Line Breaker explores how digital tokens, queue visibility, and indoor wayfinding can make hospital visits easier to navigate. Patients can register without creating an account, receive a token, and follow its status, while hospital staff can manage department queues through role-based portals.

> **Prototype notice:** This is a hackathon prototype. Sample patients, queues, accounts, messages, and floor maps are fictional demonstration data. The project is not a certified clinical system and must not be used for real patient care or emergency dispatch.

---

## At a glance

- **Patient-first registration:** Get a token without creating an account.
- **Private token tracking:** Follow a visit using a private tracking link.
- **Queue workflow:** Track token status, queue progression, and grace-period handling.
- **Indoor wayfinding:** Explore a simulated multi-floor hospital map and accessible routes.
- **Staff portals:** Department-aware workflows for Doctor, Reception, and Admin roles.
- **Privacy-aware design:** Public token lookup exposes minimal status information rather than patient details.
- **Honest demo mode:** The app clearly reports when it is using temporary in-memory storage.

## Key capabilities

| Capability | Current status | Notes |
|---|---|---|
| Patient token registration | Implemented | No-login registration flow with an opaque private tracking link. |
| Token status tracking | Implemented | Public token-number lookup is intentionally limited; private tracking uses the tracking credential. |
| Queue management | Implemented | Queue state transitions, grace-period handling, and controlled auto-advance. |
| Indoor navigation | Demo / Simulated | SVG-based, three-floor sample map with 24 locations, route calculation, and English/Hindi directions. |
| Step-free route option | Demo / Simulated | Route calculation can prefer configured lift connections. |
| Staff portals | Implemented | Doctor, Reception, and Admin workflows with role and department checks. |
| Patient-staff messaging | Demo / Simulated | In-app demonstration only; no SMS or WhatsApp provider is connected. |
| Database persistence | Requires configuration | PostgreSQL/Supabase adapter and migrations are included; without a working database, the app uses an in-memory demo store. |
| Emergency assistance | Informational | Offers a confirmed call action for India's 112 emergency number; no automatic ambulance dispatch. |

## How it works

1. **Register:** A patient completes the short no-login registration flow.
2. **Receive a token:** The system creates a queue token and a private tracking link.
3. **Track progress:** The patient checks the token's current status and available queue information.
4. **Find the department:** The indoor map demonstrates routes to configured sample locations.
5. **Manage the queue:** Authorized staff use their role-specific portal to manage department workflows.

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Styling & UI | Tailwind CSS v4, Lucide icons |
| Backend | Node.js, Express 5 |
| Database adapter | PostgreSQL via `pg`, with Supabase-compatible migrations |
| Data validation | Zod |
| Charts | Recharts |
| QR support | qrcode.react |
| Tests | Node.js test runner via `tsx` |

## Architecture

The project uses a unified TypeScript runtime:

- `src/` — React application and UI.
- `server.ts` — Express API and development server.
- `server/security.ts` — Password hashing, tracking credentials, session cookies, rate limiting, CORS, and request protections.
- `server/queueEngine.ts` — Queue state transitions, concurrency control, grace-period expiry, and progression.
- `server/navigationEngine.ts` — Multi-floor route calculation and step-by-step directions.
- `server/db.ts` — Optional PostgreSQL connection and storage-mode reporting.
- `server/store.ts` — Fictional seed data for demo mode.
- `supabase/migrations/` — Database schema and row-level security migrations.
- `tests/` — Automated unit tests for queue, security, and navigation logic.

### Demo mode vs. persistent storage

If `DATABASE_URL` is not configured or the database is unavailable, the application uses a **local in-memory demo store**. Data in this mode is temporary and should not be expected to survive a server restart.

For persistent storage, configure PostgreSQL/Supabase and apply the migrations. Follow the deployment guide and verify that the health endpoint reports PostgreSQL storage before treating persistence as active.

## Getting started

### Requirements

- Node.js compatible with the installed project dependencies
- npm
- PostgreSQL/Supabase only if you want persistent storage

### Installation

```bash
git clone https://github.com/Mr-Divyansh/api-line-breaker.git
cd api-line-breaker
npm install
```

Create your local environment file:

```bash
cp .env.example .env
```

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Available scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Express + Vite development server. |
| `npm run build` | Build the frontend for production. |
| `npm run start` | Start the unified server. |
| `npm run lint` | Run the TypeScript check. |
| `npm test` | Run automated unit tests. |

## Environment configuration

See [`.env.example`](.env.example) for the supported variables.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string for persistent storage. |
| `DATABASE_SSL` | Enable database TLS when required by the provider. |
| `SUPABASE_URL` | Supabase project URL, where applicable. |
| `SUPABASE_ANON_KEY` | Supabase anon key, where applicable. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side service role key; keep it secret. |
| `ALLOWED_ORIGINS` | Explicit browser-origin allowlist. |
| `ENABLE_DEMO_ACCOUNTS` | Controls fictional demo-account exposure. |
| `DEMO_STAFF_PASSWORD` | Password for fictional demo staff accounts. |

**Never commit `.env` files, real credentials, private tracking links, or real patient information.**

## Verification

Run the checks before submitting changes:

```bash
npm run lint
npm test
npm run build
```

For API smoke checks, review [docs/TESTING.md](docs/TESTING.md). The health endpoint should be used to verify the active storage mode rather than assuming database persistence is enabled.

## Security and privacy

Security-sensitive workflows are documented in [SECURITY.md](SECURITY.md). The current codebase includes protections such as:

- Salted `scrypt` password hashing for staff credentials.
- High-entropy private patient tracking credentials, stored as hashes server-side.
- HttpOnly session cookies for staff sessions.
- Role-based and department-scoped authorization checks.
- Rate limiting and safer API error responses.
- CORS allowlisting and security-related response headers.

These safeguards do **not** make this hackathon prototype ready for real hospital deployment. A real deployment requires database configuration, infrastructure hardening, privacy/legal review, operational testing, and appropriate clinical oversight.

## Project documentation

| Document | Description |
|---|---|
| [PRD.md](PRD.md) | Product scope and feature status. |
| [SECURITY.md](SECURITY.md) | Security policy and deployment requirements. |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Contribution workflow and guidelines. |
| [CHANGELOG.md](CHANGELOG.md) | Project changes and release history. |
| [System Architecture](docs/SYSTEM_ARCHITECTURE.md) | Runtime architecture and storage behavior. |
| [Database Schema](docs/DATABASE_SCHEMA.md) | Database structure and migration guide. |
| [API Documentation](docs/API_DOCUMENTATION.md) | REST API contracts. |
| [User Flows](docs/USER_FLOWS.md) | Patient and staff journeys. |
| [Testing Guide](docs/TESTING.md) | Automated and manual verification. |
| [Deployment Guide](docs/DEPLOYMENT.md) | Deployment configuration and checklist. |
| [UI Design Guidelines](docs/UI_DESIGN_GUIDELINES.md) | Visual system and accessibility guidance. |

## Roadmap

- Connect and validate persistent PostgreSQL/Supabase storage in the deployed environment.
- Integrate a real notification provider for SMS/WhatsApp updates.
- Replace sample indoor maps with verified hospital floor plans and location data.
- Explore indoor positioning integrations where suitable infrastructure exists.
- Complete deployment, privacy, accessibility, and security reviews before any real-world pilot.

## Team

**API Devs**  
Created for **OpenVerse '26 Hackathon**.

## License

This project is licensed under the [MIT License](LICENSE).
