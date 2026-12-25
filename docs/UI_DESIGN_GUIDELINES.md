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