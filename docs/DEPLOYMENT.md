# Deployment Guide

## Hosting Architecture

API Line Breaker uses two components in production:

1. **Frontend SPA (Vercel)**: Static Vite build (`dist/`) served with `vercel.json` SPA rewrites so direct visits and refreshes on `/track/<ref>`, `/find-place`, `/register`, `/emergency`, `/login`, `/patient`, `/reception`, `/doctor`, and `/admin` load `index.html`.
2. **Persistent Backend (`server.ts`)**: Express 5 Node.js server providing authentication (`HttpOnly` cookies), role-based access control, queue operations, Server-Sent Events (`/api/v1/events/queue`), background grace-period sweeps, rate limiters, and PostgreSQL integration.

Because `server.ts` maintains long-lived SSE streams, background timers, in-memory sessions/rate limiters, and a queue mutex, host it on a **persistent Node.js host** (e.g., Render, Railway, Fly.io, or Cloud Run) rather than stateless Vercel serverless functions.

> **Single-instance deployment requirement (hackathon demo):** Run **exactly one Express backend instance** until database-backed locking, persistent idempotency keys, and atomic PostgreSQL token sequencing (`queue_counters`) are wired in. Running 2+ instances concurrently causes duplicate/multiplied demo arrivals (per-process `demoArrivalTimer` and `lastDemoArrivalMs`), missed `idempotency_key` deduplication (per-process `recentDemoBatches` map), and in-memory `last_token_seq` contention.

`vercel.json` intentionally does **not** define a placeholder `/api/*` proxy. Once your persistent backend URL is live, either configure a `/api/:path*` rewrite in `vercel.json` pointing to that exact backend origin, or deploy the unified app (`npm run build && npm start`) directly from the persistent Node.js host.

## Environment Variables

Configure these on the **backend host** (copy names from `.env.example`; never commit real secrets):

| Variable | Required in Production | Description |
|---|---|---|
| `NODE_ENV` | Yes | Set to `production`. Automatically disables demo-account discovery endpoints and blocks `is_demo` staff accounts at `/api/v1/auth/login`. |
| `PORT` | Optional | Listening port (defaults to `3000` or host-assigned port). |
| `DATABASE_URL` | Required in production | Managed PostgreSQL / Supabase connection string. Production fails closed (`process.exit(1)` / `503 DATABASE_UNAVAILABLE`) if unset or unreachable — it never falls back to in-memory Demo Mode. |
| `DATABASE_SSL` | Conditional | Set `true` for TLS-enabled managed PostgreSQL instances (set `false` only for private non-TLS networks). |
| `ALLOWED_ORIGINS` | Recommended | Comma-separated allowlist for cross-origin browser requests (e.g., `https://api-line-breaker.vercel.app`). |
| `APP_URL` | Recommended | Public canonical URL of the deployed app (e.g., `https://api-line-breaker.vercel.app`). |
| `ENABLE_DEMO_ACCOUNTS` | Set `false` | Explicitly disables demo accounts and demo arrival simulation. |
| `DEMO_STAFF_PASSWORD` | Demo only | Custom password for fictional preview accounts (minimum 12 characters). |
| `SUPABASE_URL` | Optional | Only required if using Supabase API/client features directly. |
| `SUPABASE_ANON_KEY` | Optional | Only required if using Supabase API/client features directly. |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Only required if using Supabase administrative operations directly. |
| `VAPID_PUBLIC_KEY` | Optional | Web Push VAPID public key (must be set with private key & subject). |
| `VAPID_PRIVATE_KEY` | Optional | Web Push VAPID private key (server-side secret only). |
| `VAPID_SUBJECT` | Optional | Contact `mailto:` or `https://` URI for Web Push provider headers. |
| `VITE_API_BASE_URL` | Split hosting only | Set on Vercel to the deployed backend origin when frontend and backend use separate domains. |

## Database Migrations

Provision a managed PostgreSQL / Supabase database and apply **all five** migrations in exact order:

1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_policies.sql`
3. `supabase/migrations/003_complete_operations.sql`
4. `supabase/migrations/004_smart_queue_and_notifications.sql`
5. `supabase/migrations/005_appointments_noshow_and_constraints.sql`

> **Supabase vs. plain PostgreSQL:** Migrations `001`, `002`, and `004` reference Supabase's `auth.users(id)` and `auth.uid()`. Use Supabase PostgreSQL directly, or apply an explicit compatibility layer if hosting on standalone PostgreSQL. Also note `package.json` uses Bun (`bun install --frozen-lockfile`, `bun run build`, `bun run start`).

## Production Deployment Steps

1. Apply database migrations `001` → `002` → `003` → `004` → `005` against your production PostgreSQL / Supabase database.
2. Configure backend environment variables with `NODE_ENV=production` and `ENABLE_DEMO_ACCOUNTS=false`.
3. Build and start the backend on your persistent Node.js host:
   - Build: `npm run build`
   - Start: `npm start`
4. Deploy the frontend SPA on Vercel using the included `vercel.json` (build command: `npm run build`, output directory: `dist`).
5. Once the backend URL is verified, connect frontend `/api/*` requests via `VITE_API_BASE_URL` (with `ALLOWED_ORIGINS` set on the backend) or a `vercel.json` rewrite, or serve both frontend and backend from the same Node.js host behind HTTPS.

## Post-Deployment Verification Checklist

1. Confirm `GET /api/v1/health` returns `storage.mode: "postgres"` and `demo_mode: false`.
2. Confirm `GET /api/v1/public/demo-accounts`, `GET /api/v1/public/demo-slips`, and `GET /api/v1/public/demo-patients` return `404`.
3. Confirm unauthenticated `GET /api/v1/staff/queues` and `GET /api/v1/admin/dashboard` return `401`.
4. Confirm direct refresh on `/track/<valid-ref>` renders the tracking page without a `404`.
5. Confirm camera QR scanning works over HTTPS and `Permissions-Policy` includes `camera=(self)`.
6. Confirm a failing or unreachable API never activates local demo mode on the client.
7. Restart the backend process and confirm patients, tokens, appointments, staff accounts, queue settings, priority rules, notifications, notification preferences, push subscriptions, and reminders are all restored from PostgreSQL.

## PWA Architecture, Offline Support & Installability

### Canonical Manifest
- `/manifest.webmanifest` is the **sole** linked web app manifest in `index.html` (duplicate `/site.webmanifest` `<link rel="manifest">` was removed; `/site.webmanifest` remains on disk mirrored to identical canonical metadata for backward compatibility).
- Required fields configured: `id: "/"`, `name: "API Line Breaker — Smart Hospital Queue Management"`, `short_name: "Line Breaker"`, `start_url: "/"`, `scope: "/"`, `display: "standalone"`, `background_color: "#071020"`, `theme_color: "#0A2558"`, `categories: ["health", "medical"]`, separate `purpose: "any"` icons (`favicon.svg`, `icon-192.png`, `icon-512.png`), and dedicated safe-zone-padded `purpose: "maskable"` icons (`icon-maskable-192.png`, `icon-maskable-512.png`).

### Service Worker & Caching Strategy (`public/sw.js`)
- Versioned cache: `alb-static-shell-v2.1.0` (derived from `SW_VERSION` and `CACHE_PREFIX = 'alb-static-shell-'`).
- **Pre-cached public static assets only**: `/offline.html`, `/manifest.webmanifest`, `/icon-192.png`, `/icon-512.png`, `/icon-maskable-192.png`, `/icon-maskable-512.png`, `/apple-touch-icon.png`, `/favicon.svg`, and `/favicon-32x32.png`.
- **Runtime static allow-list (cache-first)**: Only `GET` same-origin requests to the allow-listed public icons/manifest/offline page or immutable `/assets/*` files ending in `.js`, `.mjs`, `.css`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.svg`, `.ico`, `.woff`, or `.woff2` — and only when `response.ok`, `response.type === 'basic'`, and `Cache-Control` does not include `no-store` or `private`.
- **Navigation requests**: Network-first, falling back to `/offline.html` when offline. Navigation HTML responses are not written to the cache.
- **Cache cleanup**: On `activate`, any cache matching `alb-static-shell-*` other than the current version is deleted before `clients.claim()`.

### Strict Security Exclusions (Never Cached)
- All `/api/*` requests (queue state, tokens, auth, messages, appointments, notifications, push subscriptions, health) are strictly **network-only** with zero cache lookup and zero cache fallback.
- Non-`GET` requests and cross-origin requests bypass caching completely.
- Any request with a `?track=` query parameter is strictly **network-only**.
- Private or dynamic app route HTML (`/track`, `/patient`, `/reception`, `/doctor`, `/admin`, `/login`) is never cached.
- No patient credentials, session cookies, tokens, messages, appointments, or notification histories are stored in Cache Storage.

### Offline Limitations
- Live queue positions, token status, staff dashboards, authentication, patient messaging, and emergency dispatch updates require an active internet connection.
- Neither `/offline.html` nor the in-app offline banner ever displays stale or cached queue numbers as live data.
- The indoor floor map may display basic SVG structure only if previously visited online; live hallway closures and room assignments require internet confirmation.
- Both `/offline.html` and the in-app banner direct users in a medical emergency to call **112 / 108** immediately or go straight to the nearest hospital Emergency entrance.

### Installation Behavior
- `usePWAInstall()` (`src/lib/pwa.ts`) listens for `beforeinstallprompt` and `appinstalled`, detects standalone installed mode (`display-mode: standalone` and `navigator.standalone`), and detects iOS Safari.
- The `PwaInstallButton` (`src/components/PwaControls.tsx`) is mounted in the public footer and workspace sidebar:
  - Hidden automatically when already running as an installed app.
  - Triggers the native browser install prompt when `beforeinstallprompt` is available.
  - Opens an accessible manual installation instruction dialog on iOS Safari / browsers without `beforeinstallprompt`.
  - Records dismissal with a **7-day cooldown** (`alb_pwa_install_dismissed_at` in `localStorage`) so users are not repeatedly prompted.
  - Marks the app as installed only after browser confirmation (`outcome === 'accepted'` or `appinstalled`).

### Service Worker Lifecycle & Update Process
- Registered once via the existing `registerNotificationServiceWorker()` helper in `src/lib/pushClient.ts` (called by `useServiceWorkerUpdate()` in `src/lib/pwa.ts`).
- New Service Worker versions do **not** call `skipWaiting()` automatically during `install`, avoiding mid-session asset mismatches.
- When an updated worker reaches `waiting`, `PwaStatusBanner` displays a polite update banner with **Update & Reload** and **Later**.
- Clicking **Update & Reload** posts `{ type: 'SKIP_WAITING' }` to the waiting worker, waits for `controllerchange`, and reloads cleanly once.
- Going back online triggers a polite, dismissible recovery toast so users know live data can be refreshed.
- Existing Web Push (`push` and `notificationclick` with `sanitizeInternalUrl`) handlers remain preserved in `public/sw.js`.

### Manual Browser Testing Instructions
Automated Node tests verify manifest structure, SW cache/exclusion logic, and UI wiring, but full browser PWA verification requires HTTPS (or `http://localhost`):
1. **Manifest & Installability (Chrome/Edge DevTools)**: Open **Application → Manifest**. Verify zero errors, single canonical `/manifest.webmanifest`, valid icons (`192x192`, `512x512`), and test installing via the footer/sidebar **Install App** button. Confirm the prompt hides after installation and respects dismissal cooldown.
2. **Offline Fallback**: Open **Application → Service Workers**, confirm `sw.js` is activated, switch **Network → Offline**, reload `/`, and verify `/offline.html` renders with clear offline wording, no stale queue data, retry button, indoor map caveat, and 112/108 notice. Also toggle offline while inside the SPA to verify the in-app offline banner and recovery toast on reconnect.
3. **Cache Security Check**: Visit `/api/v1/health`, `/track/<ref>`, `/login`, and `/patient`, then inspect **Application → Cache Storage → `alb-static-shell-v2.1.0`**. Confirm **no** `/api/*` responses, **no** `?track=` URLs, and **no** private route HTML appear in the cache.
4. **Service Worker Update Flow**: Bump `SW_VERSION` in `public/sw.js`, reload the app, verify the polite **Update & Reload** banner appears instead of a forced reload, click it, and confirm the old cache is removed and the new worker activates.
5. **iOS Safari**: Open the deployed HTTPS URL in Safari on iOS, tap **Install App** in the footer, verify the Add to Home Screen instructions modal appears, and confirm launching from the home screen opens in standalone mode without Safari chrome.
6. **Lighthouse PWA / Accessibility**: Run Lighthouse in Chrome DevTools or via `.github/workflows/lighthouse.yml` in a Chromium-enabled environment against a running production build.

## Supabase Free Tier Setup (Persistent Live Chat & Separate Accounts)

1. Create a free Supabase project at `https://supabase.com` and run SQL migrations **`001` through `006`** in order in the Supabase SQL Editor.
2. In **Authentication → Providers → Google**, enable Google OAuth with your OAuth Client ID/Secret and add your frontend callback URL (e.g., `https://api-line-breaker.vercel.app`) to **Redirect URLs**.
3. Configure **backend** environment variables (never expose `DATABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` in Vercel/frontend):
   - `DATABASE_URL` (Supabase Postgres connection string with SSL enabled)
   - `DATABASE_SSL=true`
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`
   - `ALLOWED_ORIGINS=https://api-line-breaker.vercel.app`
   - `ENABLE_DEMO_ACCOUNTS=false` (recommended in production)
4. Configure **frontend (Vercel)** environment variables:
   - `VITE_API_BASE_URL=https://<your-express-backend>`
   - `VITE_SUPABASE_URL=https://<your-project>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY=<your-public-anon-key>`
5. Provision real staff/doctor accounts via the Admin panel or `staff_profiles` + `doctors` tables, then test Patient (Chrome Profile 1) and Doctor (Chrome Profile 2) simultaneously against the same ticket.