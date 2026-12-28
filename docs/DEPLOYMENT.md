# Deployment Guide

## Hosting Architecture

API Line Breaker uses two components in production:

1. **Frontend SPA (Vercel)**: Static Vite build (`dist/`) served with `vercel.json` SPA rewrites so direct visits and refreshes on `/track/<ref>`, `/find-place`, `/register`, `/emergency`, `/login`, `/patient`, `/reception`, `/doctor`, and `/admin` load `index.html`.
2. **Persistent Backend (`server.ts`)**: Express 5 Node.js server providing authentication (`HttpOnly` cookies), role-based access control, queue operations, Server-Sent Events (`/api/v1/realtime`), background grace-period sweeps, rate limiters, and PostgreSQL integration.

Because `server.ts` maintains long-lived SSE streams, background timers, in-memory sessions/rate limiters, and a queue mutex, host it on a **persistent Node.js host** (e.g., Render, Railway, Fly.io, or Cloud Run) rather than stateless Vercel serverless functions.

`vercel.json` intentionally does **not** define a placeholder `/api/*` proxy. Once your persistent backend URL is live, either configure a `/api/:path*` rewrite in `vercel.json` pointing to that exact backend origin, or deploy the unified app (`npm run build && npm start`) directly from the persistent Node.js host.

## Environment Variables

Configure these on the **backend host** (copy names from `.env.example`; never commit real secrets):

| Variable | Required in Production | Description |
|---|---|---|
| `NODE_ENV` | Yes | Set to `production`. Automatically disables `/api/v1/public/demo-accounts` and `/api/v1/public/demo-slips`. |
| `PORT` | Optional | Listening port (defaults to `3000` or host-assigned port). |
| `DATABASE_URL` | Yes for persistence | Managed PostgreSQL / Supabase connection string. If unset or unreachable, the server logs a warning and falls back to in-memory Demo Mode. |
| `DATABASE_SSL` | Conditional | Set `true` for TLS-enabled managed PostgreSQL instances (set `false` only for private non-TLS networks). |
| `ALLOWED_ORIGINS` | Recommended | Comma-separated allowlist for cross-origin browser requests (e.g., `https://api-line-breaker.vercel.app`). |
| `APP_URL` | Recommended | Public canonical URL of the deployed app (e.g., `https://api-line-breaker.vercel.app`). |
| `ENABLE_DEMO_ACCOUNTS` | Set `false` | Explicitly disables demo accounts and demo arrival simulation. |
| `DEMO_STAFF_PASSWORD` | Demo only | Custom password for fictional preview accounts (minimum 12 characters). |
| `SUPABASE_URL` | Optional | Only required if using Supabase API/client features directly. |
| `SUPABASE_ANON_KEY` | Optional | Only required if using Supabase API/client features directly. |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Server-only key if using Supabase administrative operations directly. |

## Database Migrations

Provision a managed PostgreSQL / Supabase database and apply **all three** migrations in exact order:

1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_policies.sql`
3. `supabase/migrations/003_complete_operations.sql`

## Production Deployment Steps

1. Apply database migrations `001` → `002` → `003` against your production PostgreSQL / Supabase database.
2. Configure backend environment variables with `NODE_ENV=production` and `ENABLE_DEMO_ACCOUNTS=false`.
3. Build and start the backend on your persistent Node.js host:
   - Build: `npm run build`
   - Start: `npm start`
4. Deploy the frontend SPA on Vercel using the included `vercel.json` (build command: `npm run build`, output directory: `dist`).
5. Once the backend URL is verified, connect frontend `/api/*` requests to it via a `vercel.json` rewrite (or serve both frontend and backend from the same Node.js host behind HTTPS).

## Post-Deployment Verification Checklist

1. Confirm `GET /api/v1/health` returns `storage.mode: "postgres"` and `demo_mode: false`.
2. Confirm `GET /api/v1/public/demo-accounts` and `GET /api/v1/public/demo-slips` return `404`.
3. Confirm unauthenticated `GET /api/v1/staff/queues` and `GET /api/v1/admin/dashboard` return `401`.
4. Confirm direct refresh on `/track/<valid-ref>` renders the tracking page without a `404`.
5. Confirm camera QR scanning works over HTTPS and `Permissions-Policy` includes `camera=(self)`.
6. Confirm a failing or unreachable API never activates local demo mode on the client.