# Production Readiness Audit

**Audit date:** 2026-12-30  
**Audited ref:** `main` at `11f9a7e5bfc6fff829a34ad55bb683b751214a3e`  
**Fix branch:** `fix/audit-and-remediate-verified-production-readiness`

This report distinguishes source-code findings from runtime verification. A green build or workflow does not prove that PostgreSQL, Web Push, or real-browser behavior works in production.

## Critical / P0

### 1. Demo staff accounts were not blocked by the staff login route — FIXED IN THIS PR

- `server/store.ts` creates the seeded staff users with `is_demo: true`.
- The login route previously checked only that the user existed, was active, and had a matching password.
- Added `isDemoStaffAccountAllowed()` and applied it to login. Demo accounts are now rejected when `NODE_ENV=production` or storage is PostgreSQL-backed.
- Added a regression test for production, PostgreSQL, development Demo Mode, and non-demo accounts.

**Important follow-up:** the repository currently has no verified production staff-user provisioning/read path from PostgreSQL. The in-memory `users` array is seed data, and the repository has no staff-user hydration helper. Blocking demo users is the safe behavior, but it does not by itself create a usable production staff-authentication system. Production staff provisioning and database-backed user lookup must be implemented and tested before production launch.

### 2. Complete PostgreSQL operational-data hydration is not implemented / not proven — BLOCKER

- `server.ts` startup initializes the database connection, but does not hydrate the full operational store from PostgreSQL.
- `server/store.ts` still owns in-memory arrays for users, patients, tokens, departments, appointments, notifications, reminders, and audit data.
- `server/pgRepository.ts` has a mixture of write helpers and limited read helpers; the audit did not find complete loaders for staff users, patients, queue tokens, appointments, notifications, preferences, reminders, push subscriptions, reassignment history, and audit history.
- A write helper or migration is not proof of restart-safe persistence.

**Required:** define the canonical PostgreSQL-backed read/write repository for each operational entity, add startup hydration or database-backed request queries, and test create → restart → read, update → restart → read, and concurrent operations against a real disposable PostgreSQL database.

## High / P1

### 3. Web Push subscriptions and related state are not restored after restart — BLOCKER

- `server/pushService.ts` stores active subscriptions in an in-memory `Map`.
- `server.ts` persists subscription create/delete operations through PostgreSQL helpers.
- The repository has no verified loader that repopulates the in-memory subscription map from PostgreSQL at startup.
- Notification preferences and notification/reminder collections are also held in in-memory maps/arrays; their complete restore paths were not found.

**Required:** implement database-backed subscription/preferences/history reads (or remove the in-memory source of truth), persist expired-subscription status, and verify actual delivery with VAPID credentials and a real browser subscription.

### 4. Production deployment configuration is not complete — BLOCKER

- The Vercel project hosts the frontend SPA; the Express server requires a persistent Node.js backend and a configured API origin/proxy.
- No live `DATABASE_URL`, backend host, or VAPID credentials were available during this audit.
- Production startup intentionally fails closed without a reachable PostgreSQL database.

**Required:** configure and verify the persistent backend, PostgreSQL migrations 001–004, frontend API routing, production environment variables, and health/auth smoke tests. Do not use real patient data during validation.

### 5. Bundle and asset size remain high

- Latest successful Lighthouse workflow build log reports `index-*.js` at approximately 510.95 kB (141.93 kB gzip), and `AdminChartsPanel` at approximately 452.94 kB (126.19 kB gzip).
- CSS is approximately 222.45 kB (32.19 kB gzip).
- Vite reports a chunk above its 500 kB warning threshold.
- The repository contains numerous large PNG/JPEG assets; several are around 1.5–2.2 MB before optimization.

**Required:** map all asset references (including dynamically selected images), optimize only verified assets with visual comparison, and split/trim heavy dependencies without regressing QR, navigation, or demo-mode flows.

### 6. Lighthouse workflow success is not a quality-score pass

- The current Lighthouse configuration runs one audit per route (six routes) rather than three repeated runs.
- Score assertions use `warn`, so the workflow can succeed while scores are below the configured thresholds.
- The latest workflow did successfully run Lighthouse on six routes and uploaded its report artifact.

**Required:** inspect actual report scores and failing audits, use stable repeat runs, and make agreed quality gates fail the workflow when thresholds are missed.

## Medium / P2

### 7. PWA maskable icon and browser QA

- The manifest currently declares only `purpose: any` icons; no dedicated maskable icon is declared.
- Real installability, offline behavior, service-worker update behavior, camera QR scanning, keyboard navigation, screen-reader behavior, and mobile layouts still need browser/device QA.

### 8. Documentation drift — PARTLY FIXED IN THIS PR

- Deployment documentation previously omitted migration 004 and inaccurately described production fallback to in-memory Demo Mode.
- Updated deployment and database schema documentation to list migrations 001–004 and correctly state production fail-closed behavior.
- Added an explicit warning that migrations/write helpers alone do not prove complete PostgreSQL hydration.

## Verified checks

- GitHub Actions CI on the preceding main commit completed successfully.
- GitHub Actions Lighthouse workflow on the preceding main commit completed successfully and uploaded a report artifact.
- The Lighthouse log confirms six route audits ran and 26 report files were uploaded.
- The build log confirms the large-chunk warning and bundle sizes above.
- This PR adds a regression test; its CI and Lighthouse checks are pending at the time of writing.
- Live PostgreSQL, real Web Push delivery, and full browser/device QA were not run in this audit.

## Completion rule

Do not label this project 100% complete or production-ready until all P0/P1 blockers above are resolved, the PR checks pass, a disposable PostgreSQL environment proves restart-safe persistence, Web Push is verified end-to-end (or clearly scoped as optional), and manual browser QA is recorded. Hackathon-demo completeness and production readiness must be tracked separately.
