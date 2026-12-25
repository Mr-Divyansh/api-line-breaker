# Security Policy

## API Line Breaker

API Line Breaker handles hospital queue workflows and basic visit information. This policy documents the protections currently implemented in the codebase, requirements for production deployment, and how to report issues responsibly.

## Implemented Protections

- **Anonymous patient privacy**: Patients never need to create accounts or sign in. Full tracking details, event history, and simulated messages require a high-entropy opaque tracking credential (`tracking_token`, stored only as a SHA-256 hash server-side). Public token-number lookup (`/api/v1/public/status/:tokenNumber`) exposes minimal queue status only with no personal details or message history.
- **Staff session management**: Staff authentication uses `HttpOnly` session cookies (`SameSite=None; Secure; Partitioned` over HTTPS, `SameSite=Lax` on local HTTP) rather than `localStorage`. State-changing cookie-authenticated requests are checked for same-origin / custom-header consistency.
- **Password handling**: Staff passwords require a minimum of 12 characters and are hashed with salted `scrypt` and constant-time comparison (`timingSafeEqual`).
- **Role-based & department-scoped access**: Server endpoints enforce roles (`Admin`, `Doctor`, `Receptionist`). Doctors are restricted to their assigned department; global queue timer settings (`PATCH /api/v1/settings/queue`) are restricted to `Admin` only.
- **Rate limiting & safe errors**: Sliding-window rate limiting protects login, public registration, token tracking, and messaging endpoints. A global error handler prevents internal stack traces from reaching clients.
- **Headers & CORS**: Explicit origin allowlist (`ALLOWED_ORIGINS` plus same-origin) with `Access-Control-Allow-Credentials`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.

## Requirements Before Real Hospital Deployment

- Connect a managed PostgreSQL/Supabase instance (`DATABASE_URL`), apply `supabase/migrations/001_initial_schema.sql` and `002_rls_policies.sql`, and disable demo accounts (`ENABLE_DEMO_ACCOUNTS=false`).
- Configure HTTPS termination, explicit `ALLOWED_ORIGINS`, and strong unique secrets in environment variables.
- Replace in-memory rate limiting with a shared store (e.g., Redis) when running multiple server instances.
- Complete legal, clinical, and data-protection review prior to storing real patient records.

## Reporting a Vulnerability

1. Do not publicly disclose the issue before review.
2. Do not access, alter, or expose real patient information.
3. Share clear, minimal reproduction steps privately with the maintainers.

**Security contact:** Add an official project security email before publishing publicly.

## Sensitive Information Rules

Never commit passwords, API keys, database connection strings, private tokens, real patient records, or `.env` files. Use `.env.example` for template keys only.