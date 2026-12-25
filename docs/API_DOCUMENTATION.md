# API Documentation

Base path: `/api/v1`. All responses return `{ success: true, data }` or `{ success: false, error: { code, message } }`.

## Public / Patient Endpoints (No Login Required)

| Method & Path | Purpose | Privacy / Notes |
|---|---|---|
| `GET /health` | Server health, `demo_mode`, and `storage` status | No PII |
| `GET /departments` | Active OPD departments with live queue counts | No PII |
| `GET /doctors?department_id=` | Active doctors for a department | Public display names only |
| `POST /public/register-token` | No-login registration & atomic token issuance | Rate-limited; returns `{ token, tracking_token, tracking_path }` |
| `GET /public/track/:trackingToken` | Full token status, event history, and simulated messages | Requires opaque `tracking_token`; staff names redacted |
| `GET/POST /public/track/:trackingToken/messages` | Read/send simulated patient messages | Ownership verified via `tracking_token` |
| `GET /public/status/:tokenNumber` | Minimal public status lookup | Zero PII, no history, no messages |
| `GET /navigation/floors`, `/locations`, `/graph`, `/route` | Indoor map & multi-floor Dijkstra route | Supports `?accessible=true` for step-free lift routing |
| `GET /public/demo-accounts`, `/public/demo-slips` | Demo Mode preview helpers | Disabled (404) when Demo Mode is off |

## Staff Auth Endpoints

| Method & Path | Purpose | Notes |
|---|---|---|
| `POST /auth/login` | Sign in with email & password | Sets `HttpOnly` cookie `alb_session`; returns `{ user, session_mode: 'cookie' }` |
| `POST /auth/logout` | Clear session cookie & invalidate session | Requires cookie or header |
| `GET /auth/me` | Current signed-in staff user | Protected |

## Protected Staff & Admin Endpoints

| Method & Path | Allowed Roles | Notes |
|---|---|---|
| `GET /staff/queues` | Doctor, Receptionist, Admin | Doctors scoped to assigned department |
| `GET /patients/search` | Receptionist, Doctor, Admin | Protected patient lookup |
| `POST /patients`, `POST /queues/tokens` | Receptionist, Doctor, Admin | Walk-in issuance returns private `tracking_token` |
| `POST /queues/departments/:id/call-next` | Doctor, Admin | Serialized via `AsyncMutex` |
| `PATCH /queues/tokens/:id/status` | Doctor, Admin | Enforces `ALLOWED_TRANSITIONS` state machine |
| `POST /queues/tokens/:id/extend` | Doctor, Receptionist, Admin | Only `Called`, `Skipped`, `No Show`; preserves true `previous_status` |
| `GET/POST /queues/tokens/:id/messages` | Doctor, Receptionist, Admin | Simulated in-app messaging |
| `GET /settings/queue` | Staff / Admin | Returns timer configuration |
| `PATCH /settings/queue` | **Admin only** | Updates grace period, extension default, `auto_no_show_enabled`, `auto_advance_enabled` |
| `GET /admin/dashboard`, `/admin/staff`, `/admin/departments`, `/admin/locations`, `/admin/audit-logs`, `/analytics/*` | **Admin only** | Enforces 12-char min password when creating staff |