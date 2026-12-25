# Contributing Guide

Thank you for contributing to **API Line Breaker**.

## Local Development

```bash
npm install
cp .env.example .env
npm run dev
```

## Verification Checks

Run these before submitting a pull request:

```bash
npm run lint    # TypeScript type-check (tsc --noEmit)
npm test      # Automated unit tests (node:test via tsx)
npm run build   # Production Vite bundle check
```

## Guidelines

1. Keep patient-facing flows **no-login**; never require patient accounts or expose PII through token numbers.
2. Keep staff authentication in `HttpOnly` cookies (never store staff auth tokens in `localStorage`).
3. Enforce role and department checks on the server for every protected route.
4. Use Lucide icons consistently with matching stroke width and sizing.
5. Respect `prefers-reduced-motion` for all UI and map animations.
6. Label demo data, simulated messaging, and in-memory fallback clearly; never commit secrets or real patient data.