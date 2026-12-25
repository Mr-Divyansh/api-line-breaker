# Changelog

All notable changes to **API Line Breaker** are recorded here.

## [0.2.0] - 2026-12-24

### Added
- No-login `Get My Token` flow starting with a 13-category Lucide icon problem selector, non-diagnosis notice, and Emergency redirect.
- High-entropy opaque patient tracking credentials (`tracking_token`, SHA-256 hashed server-side) powering `/?track=...` live tracking and private simulated messaging.
- Redesigned *"Where are you currently?"* Get Location card with `idle`/`loading`/`granted`/`denied`/`unavailable` states and manual landmark fallback.
- Upgraded `960×560` multi-floor indoor SVG blueprint across 3 floors (24 locations), zoom/pan controls, step-free lift toggle, corridor-aware English/Hindi instructions, Web Speech API voice playback, and lightweight animations honoring `prefers-reduced-motion`.
- PostgreSQL/Supabase adapter (`server/db.ts`) and numbered migrations (`supabase/migrations/001_initial_schema.sql`, `002_rls_policies.sql`).
- Modular backend engines: `server/security.ts`, `server/queueEngine.ts`, and `server/navigationEngine.ts`.
- Private printable/copyable QR slip box on the Reception dashboard after walk-in token issuance.
- Automated unit tests (`tests/queueEngine.test.ts`, `tests/security.test.ts`, `tests/navigationEngine.test.ts`) runnable via `npm test`.
- 14 OPD departments in Demo Mode so every problem category maps to its own live queue.

### Changed
- Migrated staff authentication from `localStorage` tokens to `HttpOnly` session cookies with CSRF verification.
- Enforced 12-character minimum staff password policy with salted `scrypt` hashing.
- Restricted `PATCH /api/v1/settings/queue` to `Admin` only; Doctor dashboard now shows the global grace period as read-only with `auto_advance_enabled` status.
- Added honest storage status banners in Admin dashboard (`DEMO MODE — local in-memory store` when `DATABASE_URL` is unset).
- Homepage Live Department Queues table shows top 6 queues by default with a toggle to expand all 14.

### Fixed
- Fixed grace-period extension bug where `previous_status` was overwritten before writing the audit/history event.
- Restricted `/extend` eligibility strictly to `Called`, `Skipped`, and `No Show` tokens.
- Added `AsyncMutex` serialization and duplicate-call guards to prevent race conditions during token issuance and automatic queue progression.
- Protected staff-only registration, lookup, and messaging endpoints with role and department checks.
- Removed hardcoded demo passwords from frontend login code and gated demo role listings to Demo Mode only.

## [0.1.0] - Initial Imported MVP
- Initial full-stack React + Vite + Express + TypeScript demo application with queue dashboards, QR check-in, emergency help modal, and basic indoor map.