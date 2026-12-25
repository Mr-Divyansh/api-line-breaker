# API Line Breaker

### Break the Queue. Not the Patient's Time.

**Smart Digital Hospital Queue & Indoor Navigation Management System**  
Developed by **API Devs** for the OpenVerse '26 Hackathon.

---

## Feature Status Summary

| Area | Status | Notes |
|---|---|---|
| No-login patient flow (`Get My Token`) | Implemented | Problem-category icon grid (13 Lucide icons, non-diagnostic notice) → minimal registration → opaque tracking link (`/?track=...`). |
| Live queue tracking & status history | Implemented | Full details & simulated messaging require the private tracking credential; public token-number lookup returns minimal status only (no PII). |
| Get Location & indoor navigation map | Implemented (Simulated Map) | `960×560` multi-floor SVG blueprint, corridor-aware EN/HI steps, step-free lift toggle, zoom/pan, Web Speech API voice guidance. Indoor GPS is clearly flagged as approximate only. |
| Staff portals (Doctor, Reception, Admin) | Implemented | HttpOnly cookie sessions, CSRF checks, role-based & department-scoped API authorization, grace period expiry, auto-advance, and Admin-only timer settings. |
| Data persistence | Demo Mode / Requires Config | Runs in **DEMO MODE — local in-memory store** when `DATABASE_URL` is unset. PostgreSQL/Supabase adapter (`server/db.ts`) and migrations (`supabase/migrations/001_initial_schema.sql`, `002_rls_policies.sql`) are ready to connect. |
| Messaging & Emergency Help | Simulated / Informational | In-app messages are simulated (no SMS/WhatsApp). Emergency Help provides explicit confirmation before `tel:112` (no automated ambulance dispatch). |

## Architecture & Stack

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Lucide icons, `qrcode.react`, Recharts.
- **Backend**: Express 5 (`server.ts`) serving `/api/v1/*` plus Vite dev middleware on port `3000` (single-server setup).
- **Core server modules**:
  - `server/security.ts` — Salted `scrypt` password hashing, 12-character minimum staff passwords, high-entropy opaque patient tracking credentials (SHA-256 hashed server-side), HttpOnly session cookies, sliding-window rate limiting, CORS allowlist, security headers, CSRF checks.
  - `server/queueEngine.ts` — Strict state machine (`ALLOWED_TRANSITIONS`), `AsyncMutex` concurrency serialization, extension eligibility checks, grace-period expiry (`No Show`) and safe auto-advance.
  - `server/navigationEngine.ts` — Multi-floor Dijkstra routing with optional step-free lift routing and corridor-aware English/Hindi instructions.
  - `server/db.ts` — PostgreSQL/Supabase `pg.Pool` adapter reporting honest storage status (`postgres` vs. `demo-memory`).
  - `server/store.ts` — Demo-mode seed data (14 OPD departments, 3-floor indoor graph with 24 locations, fictional accounts and queues).

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`.

### Scripts

- `npm run dev` — Start Express + Vite dev server on port 3000.
- `npm run build` — Build frontend assets with Vite.
- `npm run lint` — TypeScript check (`tsc --noEmit`).
- `npm test` — Run automated unit tests (`tsx --test tests/*.test.ts`).

### Environment Variables

See `.env.example` for all supported variables: `DATABASE_URL`, `DATABASE_SSL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGINS`, `ENABLE_DEMO_ACCOUNTS`, and `DEMO_STAFF_PASSWORD`. Never commit real credentials or `.env` files.

### Demo Accounts (Demo Mode Only)

When `ENABLE_DEMO_ACCOUNTS` is enabled and PostgreSQL is not connected, `/api/v1/public/demo-accounts` exposes fictional preview staff accounts (`admin@hospital.demo`, `dr.mehta@hospital.demo`, `dr.kulkarni@hospital.demo`, `dr.nair@hospital.demo`, `reception@hospital.demo`) using the configured `DEMO_STAFF_PASSWORD` (default demo value shown only inside the Demo Mode login panel).

## Project Documentation

| Document | Purpose |
|---|---|
| [PRD.md](PRD.md) | Product scope and status matrix |
| [SECURITY.md](SECURITY.md) | Implemented safeguards and responsible disclosure |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Contributor workflow and checks |
| [CHANGELOG.md](CHANGELOG.md) | Release and upgrade history |
| [docs/SYSTEM_ARCHITECTURE.md](docs/SYSTEM_ARCHITECTURE.md) | Runtime architecture |
| [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | Relational schema and migration guide |
| [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) | REST API contracts |
| [docs/USER_FLOWS.md](docs/USER_FLOWS.md) | Patient and staff journeys |
| [docs/TESTING.md](docs/TESTING.md) | Automated and manual testing |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Production deployment checklist |
| [docs/UI_DESIGN_GUIDELINES.md](docs/UI_DESIGN_GUIDELINES.md) | Brand colors, icons, and accessibility |

## Brand Identity

- **Project:** API Line Breaker — **Team:** API Devs
- **Tagline:** Break the Queue. Not the Patient's Time.
- **Colors:** Deep Navy `#123B66`, Medical Blue `#1769E0`, Soft Blue `#EAF3FF`, Calm Green `#16A36A`, Amber `#F59E0B`, Emergency Red `#DC4545`

---

*Demo Notice: All sample patients, queues, messages, and floor maps are fictional demonstration data. Not for clinical use.*