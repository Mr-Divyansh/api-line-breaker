export interface SmoothScrollConfig {
  /** Exponential damping factor (higher = snappier, lower = silkier inertia). */
  damping: number;
  /** Maximum scroll velocity in px/sec so fast wheel spins stay calm and readable. */
  maxSpeedPxPerSec: number;
  /** Maximum allowed distance between targetY and currentY to prevent runaway scroll queues. */
  maxBacklogPx: number;
  /** Snap threshold in px when approaching targetY. */
  snapEpsilonPx: number;
}

export const DEFAULT_SMOOTH_SCROLL_CONFIG: SmoothScrollConfig = {
  damping: 6.4,
  maxSpeedPxPerSec: 1120,
  maxBacklogPx: 640,
  snapEpsilonPx: 0.35,
};

/**
 * Normalizes a WheelEvent delta into a gentle, consistent pixel impulse.
 */
export function normalizeWheelDelta(
  deltaY: number,
  deltaMode: number,
  viewportHeight: number,
): number {
  const safeVh = Math.max(320, viewportHeight || 800);
  const multiplier = deltaMode === 1 ? 20 : deltaMode === 2 ? safeVh * 0.55 : 0.62;
  return Math.max(-130, Math.min(130, deltaY * multiplier));
}

/**
 * Advances targetY while clamping both page bounds and queue backlog ahead of currentY.
 */
export function clampTargetBacklog(
  currentY: number,
  targetY: number,
  step: number,
  maxScroll: number,
  maxBacklogPx = DEFAULT_SMOOTH_SCROLL_CONFIG.maxBacklogPx,
): number {
  const safeMax = Math.max(0, maxScroll);
  const rawNext = targetY + step;
  const boundedToBacklog = Math.max(
    currentY - maxBacklogPx,
    Math.min(currentY + maxBacklogPx, rawNext),
  );
  return Math.max(0, Math.min(safeMax, boundedToBacklog));
}

/**
 * Advances currentY toward targetY with frame-rate-independent damping AND
 * a strict maximum velocity cap for silky, speed-limited scrolling.
 */
export function stepSmoothScroll(
  currentY: number,
  targetY: number,
  dtSec: number,
  config: SmoothScrollConfig = DEFAULT_SMOOTH_SCROLL_CONFIG,
): { nextY: number; settled: boolean } {
  const safeDt = Math.min(0.05, Math.max(0.001, dtSec));
  const diff = targetY - currentY;

  if (Math.abs(diff) <= config.snapEpsilonPx) {
    return { nextY: targetY, settled: true };
  }

  const alpha = 1 - Math.exp(-config.damping * safeDt);
  const idealStep = diff * alpha;
  const maxStep = config.maxSpeedPxPerSec * safeDt;
  const clampedStep = Math.max(-maxStep, Math.min(maxStep, idealStep));
  const nextY = currentY + clampedStep;

  if (Math.abs(targetY - nextY) <= config.snapEpsilonPx) {
    return { nextY: targetY, settled: true };
  }

  return { nextY, settled: false };
}

/**
 * Computes a balanced, readable arrival progress for the Hospital-to-Home road
 * so the ambulance is visibly entering from the left side as soon as the band
 * scrolls into view, glides steadily along the curve, and settles smoothly at
 * the doorway before hitting the bottom of the page.
 */
export function computeArrivalProgress(
  rectTop: number,
  viewportHeight: number,
  topAtMaxScroll: number,
  startVisibleFraction = 0.09,
): number {
  const vh = Math.max(320, viewportHeight || 800);
  const startTop = vh * 0.98;
  // Ensure the doorway is always comfortably reached before max scroll on any screen height
  const endTop = Math.min(startTop - 160, Math.max(vh * 0.16, topAtMaxScroll + 84));
  const raw = (startTop - rectTop) / Math.max(1, startTop - endTop);
  const p = Math.max(0, Math.min(1, raw));

  // Gentle linear-weighted smoothstep keeps mid-road motion lively and readable
  const smoothstep = p * p * (3 - 2 * p);
  const eased = 0.62 * p + 0.38 * smoothstep;

  const base = Math.max(0, Math.min(0.25, startVisibleFraction));
  return base + eased * (1 - base);
}
