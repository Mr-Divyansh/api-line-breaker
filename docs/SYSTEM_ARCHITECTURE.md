# System Architecture

## Overview

API Line Breaker uses a unified TypeScript full-stack runtime:

- **Frontend (`src/`)**: React 19 + Vite + Tailwind CSS v4 single-page application.
- **API & Server (`server.ts`)**: Express 5 server hosting `/api/v1/*` routes and mounting Vite middleware in development on port `3000` (with HMR disabled in hosted preview environments).
- **Domain Modules (`server/`)**:
  - `server/security.ts` — `scrypt` hashing, 12-char min policy, opaque SHA-256 tracking credentials, HttpOnly cookie helpers, sliding-window rate limiting, CORS allowlist, security headers, CSRF validation.
  - `server/queueEngine.ts` — `ALLOWED_TRANSITIONS`, `EXTENDABLE_STATUSES`, `sortWaitingTokens`, `AsyncMutex`, `evaluateGraceExpiryAndProgression`.
  - `server/navigationEngine.ts` — Multi-floor Dijkstra pathfinding with `accessibleOnly` lift filtering and corridor-aware EN/HI steps.
  - `server/db.ts` — Optional `pg.Pool` connection adapter reporting live storage status (`postgres` vs. `demo-memory`).
  - `server/store.ts` — In-memory Demo Mode dataset (14 OPD departments, 3-floor 24-node hospital graph, fictional accounts and queues).

## Storage Mode Behavior

- If `DATABASE_URL` is configured and reachable, `getDatabaseStatus()` reports `mode: 'postgres'` and PostgreSQL adapter helpers are active.
- Otherwise, the server runs transparently in **DEMO MODE — local in-memory store** (`persistent: false`), surfacing this status in `/api/v1/health` and the Admin dashboard.

## State & Concurrency

Queue mutations (`register-token`, `queues/tokens`, `call-next`, `status`, `extend`) execute inside `queueMutex.run(...)` so token issuance, status transitions, and automatic grace-expiry progression cannot interleave or duplicate calls.