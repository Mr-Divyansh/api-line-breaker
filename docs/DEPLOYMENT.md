# Deployment Guide

## Environment Variables

Copy `.env.example` and configure for your target environment:

| Variable | Required in Production | Description |
|---|---|---|
| `NODE_ENV` | Yes | Set to `production`. |
| `PORT` | Optional | Listening port (defaults to `3000`). |
| `DATABASE_URL` | Yes for persistence | PostgreSQL / Supabase connection string. If unset, runs in Demo Mode in-memory store. |
| `DATABASE_SSL` | Conditional | Set `true` for managed TLS PostgreSQL instances. |
| `ALLOWED_ORIGINS` | Recommended | Comma-separated allowlist for cross-origin browser requests. |
| `ENABLE_DEMO_ACCOUNTS` | Set `false` | Disables `/api/v1/public/demo-accounts` and `/public/demo-slips`. |
| `DEMO_STAFF_PASSWORD` | Demo only | Custom password for fictional preview accounts (min 12 chars). |

## Production Steps

1. Provision a managed PostgreSQL / Supabase database.
2. Apply migrations in order:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_policies.sql`
3. Build the frontend: `npm run build`.
4. Start the unified server behind HTTPS termination: `npm start`.
5. Confirm `GET /api/v1/health` reports `storage.mode: "postgres"` and `demo_mode: false`.