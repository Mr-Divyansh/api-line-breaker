# Testing Strategy

## Automated Unit Tests

Run all automated tests with Node's built-in test runner via `tsx`:

```bash
npm test
```

Test suites in `/tests/`:
- `tests/queueEngine.test.ts` — Valid/invalid status transitions, `canExtendStatus` eligibility, Emergency priority ordering, grace expiry (`No Show`) + single auto-advance without duplicate calls, and `AsyncMutex` concurrency serialization.
- `tests/security.test.ts` — Salted `scrypt` password hashing, 12-character minimum password policy, high-entropy opaque tracking credentials and SHA-256 verification, cookie parsing, sliding-window rate limiting, and CSRF origin/header validation.
- `tests/navigationEngine.test.ts` — Multi-floor Dijkstra routing, step-free lift accessibility filtering, corridor-aware EN/HI steps, unknown/unreachable error codes, and full connectivity from Main Entrance (`ENT-01`) to every seeded location.

## Type-Check & Build

```bash
npm run lint    # tsc --noEmit
npm run build   # Vite production bundle
```

## Live Smoke Checks

After starting the server, verify:
1. `GET /api/v1/health` returns honest `demo_mode` and `storage` metadata.
2. `POST /api/v1/public/register-token` issues a token + opaque `tracking_token` without login.
3. `GET /api/v1/public/status/:tokenNumber` returns zero PII / history / messages.
4. Protected endpoints (`/api/v1/staff/queues`, `/api/v1/admin/dashboard`) reject unauthenticated requests with `401`.
5. `PATCH /api/v1/settings/queue` rejects Doctors with `403` and succeeds for Admins.
6. `GET /api/v1/navigation/route?from=ENT-01&to=RAD-02&accessible=true` returns a lift-accessible multi-floor route.