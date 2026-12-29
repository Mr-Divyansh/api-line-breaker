# UI Design Guidelines

## Brand Palette

- **Deep Navy**: `#123B66` (headings, primary structure, footer)
- **Medical Blue**: `#1769E0` (primary actions, route highlights, active controls)
- **Soft Blue**: `#EAF3FF` (surface tints, callout panels)
- **Calm Green**: `#16A36A` (serving/completed states, lift-accessible confirmations)
- **Warning Amber**: `#F59E0B` / `#B45309` (called tokens, grace countdown)
- **Emergency Red**: `#DC4545` (emergency help, priority escalation, errors)
- **Neutral Slate**: `#64748B` (secondary copy, table headers)

## Iconography & Typography

- Use **Lucide** icons exclusively with consistent stroke width (`1.75` on category cards) and sizing. Do not mix disparate icon styles.
- Pair display headings (`Plus Jakarta Sans` / `font-display`) with tabular monospace numerals (`font-mono tabular-nums`) for token numbers, countdowns, and wait times.

## Motion & Accessibility

- Use lightweight CSS/SVG transitions and animations (`alb-route-flow`, `alb-route-draw`, `alb-pulse-ring`, `alb-panel-enter`).
- Honor `@media (prefers-reduced-motion: reduce)` across all animated elements.
- Provide clear `role="status"` / `role="alert"` regions, keyboard-accessible buttons, explicit confirmation before `tel:112`, and step-free route toggles on the indoor map.

## P2 Phase 1 — Accessibility & Performance Optimization

### Accessibility Improvements
- **Skip links & landmarks**: Added `.alb-skip-link` ("Skip to main content") and `id="main-content"` (`tabIndex={-1}`) across public pages (`App.tsx`), `WorkspaceShell.tsx`, and `DisplayScreenView.tsx` (with `<header>` + `<main>` landmarks).
- **Focus indicators**: Added consistent global `*:focus-visible` outlines (`2px solid #1677F2` light / `--alb-nav-cyan` dark) in `src/index.css`.
- **Navigation & table semantics**: Added `aria-current="page"` on active links in `PublicHeader.tsx` and `WorkspaceShell.tsx`, accessible `aria-label` names on brand buttons and abbreviated mobile workspace tabs, `aria-hidden="true"` on decorative icons/underlines, and `<caption className="sr-only">` + `<th scope="col">` on the Admin Department Breakdown table.
- **Live regions**: Added polite `aria-live="polite"` route-change announcements in `App.tsx` and live serving-token change announcements in `DisplayScreenView.tsx`.
- **Interactive indoor map**: Updated `HospitalMapSvg.tsx` root `<svg>` from `role="img"` to `role="group"` so assistive tech can traverse room buttons, added keyboard handlers (`Enter`/`Space`) to bridge portals, and restored visible focus indicators on rooms and bridges.
- **Chart semantics**: Added descriptive `role="img"` + `aria-label` wrappers and `aria-pressed` timeframe toggles in `AdminChartsPanel.tsx`.
- **Contrast**: Raised muted labels in `DisplayScreenView.tsx` (`text-white/45` → `text-white/75`, `text-white/60`/`65` → `text-white/75`–`80`) for legibility against `#0D2A4A`.

### Performance Optimizations & Measured Bundle Comparison
- Kept `HomeView` eagerly loaded for fast initial `/` paint while lazy-loading 13 secondary routes inside `Suspense` + `ViewErrorBoundary` (chunk-load recovery + `RouteLoadingFallback`).
- Extracted Recharts visualizations out of `AdminDashboard.tsx` into lazy-loaded `AdminChartsPanel.tsx` using Vite/Rolldown automatic dynamic-import chunking (avoiding `manualChunks` preload leakage into `index.html`).

| Metric | Before | After | Change |
|---|---:|---:|---:|
| Eager initial `/` JS (raw) | 3,230.89 KB | 1,039.00 KB | -2,191.89 KB (-67.8%) |
| Eager initial `/` JS (gzip) | 653.89 KB | 201.50 KB | -452.39 KB (-69.2%) |
| Initial CSS (raw / gzip) | 263.13 KB / 32.97 KB | 264.40 KB / 33.17 KB | +1.27 KB / +0.20 KB |
| JS chunk count | 1 monolithic file | 43 code-split chunks | Route & chart isolation |
| `AdminChartsPanel` (Recharts) | Eager in `index.js` | Lazy 1,145.24 KB raw (259.97 KB gzip) | Deferred off `/` |
| `TrackTokenView` (`jsqr`) | Eager in `index.js` | Lazy 338.00 KB raw (72.58 KB gzip) | Deferred off `/` |

### Lighthouse Status & Remaining Issues
- **Lighthouse / axe**: `lighthouse`, `lhci`, `chromium`, `google-chrome`, `playwright`, and `axe` are not installed in this runtime, so formal automated Lighthouse/WCAG AA certification scores are **not fabricated** and should be run via `.github/workflows/lighthouse.yml` or local Chrome DevTools.
- **Remaining performance bottlenecks**:
  - `public/assets/aistudio/` contains 34 files totaling ~29.14 MB copied into `dist/assets/aistudio/` (most unreferenced in `src/`/`index.html`).
  - Several bundled JPEGs in `src/assets/images/` are 448–883 KB each and could be converted to responsive WebP/AVIF.
  - `HomeView` still imports `qrcode.react` and `src/lib/api.ts` still imports `localDemoDb.ts` eagerly, keeping `index.js` at ~201.50 KB gzip.
- **Remaining accessibility checks**: Full screen-reader (NVDA/VoiceOver), 200% browser zoom, keyboard-only modal focus-trap verification, and automated axe-core scans remain pending manual browser QA.