# Product Requirements Document (PRD)

**Project:** API Line Breaker  
**Team:** API Devs  
**Tagline:** Break the Queue. Not the Patient's Time.  
**Event:** OpenVerse '26 Hackathon

## Status Legend
- **Implemented**: Working in the current build.
- **Demo / Simulated**: Working with fictional sample data or local in-memory state.
- **Requires Configuration**: Ready in code, activates once environment variables/database are provided.
- **Planned**: Future roadmap outside this hackathon build.

## Functional Scope

| Requirement | Status | Implementation |
|---|---|---|
| No-login patient registration (`Get My Token`) | Implemented | 13-category Lucide icon problem grid with non-diagnosis notice, minimal registration, immediate opaque tracking link. |
| Emergency redirect from problem grid | Implemented | Emergency card routes to Emergency Help with explicit confirmation before dialing `tel:112`. |
| Anonymous private token tracking | Implemented | High-entropy `tracking_token` (`/?track=...`), hashed server-side; zero PII on public token-number lookup. |
| Live queue countdown & auto-expiry | Implemented | Configurable grace period, automatic `No Show` transition, optional auto-advance without duplicate calls. |
| Grace period extension | Implemented | Allowed only for `Called`, `Skipped`, and `No Show` tokens; preserves true `previous_status` in history/audit. |
| Simulated patient-staff messaging | Demo / Simulated | In-app demo message log gated by private tracking credential (patient) or staff RBAC. No SMS/WhatsApp. |
| Get Location prompt | Implemented | Prominent *"Where are you currently?"* card with `idle`/`loading`/`granted`/`denied`/`unavailable` states + manual fallback. Honest indoor GPS limitation. |
| Multi-floor indoor navigation map | Demo / Simulated | `960×560` SVG blueprint (3 floors, 24 locations), zoom/pan, step-free lift toggle, EN/HI corridor steps, Web Speech API playback. |
| Staff dashboards (Doctor, Reception, Admin) | Implemented | HttpOnly cookie login, department-scoped doctor controls, walk-in private QR slips, Admin analytics & settings. |
| PostgreSQL / Supabase persistence | Requires Configuration | `server/db.ts` + numbered migrations ready; defaults to honest **Demo Mode local in-memory store**. |
| Real SMS / WhatsApp alerts | Planned | External messaging provider integration not configured. |
| Indoor BLE / Wi-Fi positioning | Planned | Browser GPS cannot pinpoint indoor rooms reliably. |
| Automated emergency dispatch | Planned / Out of Scope | App does not contact ambulances automatically. |