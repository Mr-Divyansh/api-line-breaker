// Native-first scrolling utilities + jitter-free scroll direction detector.
// Preserves 100% native precision-touchpad, mouse-wheel, and mobile touch
// momentum scrolling — never intercepts wheel events or calls preventDefault().

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/**
 * Programmatically scrolls to a vertical position using native compositor smooth
 * scrolling (instant when prefers-reduced-motion is enabled). Never hijacks
 * user wheel or touch input.
 */
export function smoothScrollToY(targetY: number, _durationMs = 600) {
  if (typeof window === 'undefined') return;
  const maxY = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  );
  const clampedTarget = Math.max(0, Math.min(targetY, maxY));
  if (Math.abs(clampedTarget - (window.scrollY || 0)) < 2) return;

  window.scrollTo({
    top: clampedTarget,
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
  });
}

/**
 * Programmatically scrolls an element into view beneath the fixed header using
 * native compositor smooth scrolling.
 */
export function smoothScrollToElement(elementId: string, offsetPx = 88) {
  if (typeof window === 'undefined') return;
  const el = document.getElementById(elementId);
  if (!el) return;
  const top = el.getBoundingClientRect().top + (window.scrollY || 0) - offsetPx;
  smoothScrollToY(top);
}

/**
 * Deprecated no-op retained for API compatibility.
 * Global JS wheel-hijacking breaks high-frequency precision trackpad scrolling;
 * native browser scrolling must remain active at all times.
 */
export function enableSmoothWheelScroll(): () => void {
  return () => {};
}

/**
 * Accumulated directional hysteresis tracker for scroll-synced decorative cues.
 * Ignores tiny precision-touchpad micro-reversals / momentum settle bounces so
 * directional sprites never flicker or flip mid-gesture.
 */
export interface ScrollDirectionState {
  lastY: number;
  facingForward: boolean;
  accumulatedDelta: number;
}

export function createScrollDirectionState(initialY = 0): ScrollDirectionState {
  return {
    lastY: initialY,
    facingForward: true,
    accumulatedDelta: 0,
  };
}

export function updateScrollDirection(
  state: ScrollDirectionState,
  currentY: number,
  thresholdPx = 14,
): boolean {
  const delta = currentY - state.lastY;
  state.lastY = currentY;

  if (currentY <= 4) {
    state.facingForward = true;
    state.accumulatedDelta = 0;
    return state.facingForward;
  }

  if (Math.abs(delta) < 0.5) {
    return state.facingForward;
  }

  // Reset accumulator when scroll direction reverses so micro-bounces must
  // overcome the full threshold before flipping the visual orientation.
  if (
    (delta > 0 && state.accumulatedDelta < 0) ||
    (delta < 0 && state.accumulatedDelta > 0)
  ) {
    state.accumulatedDelta = 0;
  }

  state.accumulatedDelta += delta;

  if (state.accumulatedDelta >= thresholdPx) {
    state.facingForward = true;
    state.accumulatedDelta = 0;
  } else if (state.accumulatedDelta <= -thresholdPx) {
    state.facingForward = false;
    state.accumulatedDelta = 0;
  }

  return state.facingForward;
}
