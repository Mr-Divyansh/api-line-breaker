// Lightweight, accessible smooth-scrolling utility using requestAnimationFrame
// with comfortable cubic easing and instant cancellation on user input.

let activeRafId: number | null = null;
let cancelListenersAttached = false;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function stopActiveScroll() {
  if (activeRafId !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(activeRafId);
    activeRafId = null;
  }
  detachCancelListeners();
}

function detachCancelListeners() {
  if (!cancelListenersAttached || typeof window === 'undefined') return;
  window.removeEventListener('wheel', stopActiveScroll);
  window.removeEventListener('touchstart', stopActiveScroll);
  window.removeEventListener('keydown', stopActiveScroll);
  cancelListenersAttached = false;
}

function attachCancelListeners() {
  if (cancelListenersAttached || typeof window === 'undefined') return;
  window.addEventListener('wheel', stopActiveScroll, { passive: true, once: true });
  window.addEventListener('touchstart', stopActiveScroll, { passive: true, once: true });
  window.addEventListener('keydown', stopActiveScroll, { passive: true, once: true });
  cancelListenersAttached = true;
}

function easeInOutQuart(t: number): number {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

export function smoothScrollToY(targetY: number, durationMs = 820) {
  if (typeof window === 'undefined') return;

  stopActiveScroll();

  const maxY = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  );
  const clampedTarget = Math.max(0, Math.min(targetY, maxY));
  const startY = window.scrollY;
  const distance = clampedTarget - startY;

  if (Math.abs(distance) < 2) return;

  if (prefersReducedMotion()) {
    window.scrollTo({ top: clampedTarget, behavior: 'auto' });
    return;
  }

  // Scale duration gently by distance so short hops feel balanced and long glides stay silky
  const scaledDuration = Math.min(
    durationMs,
    Math.max(420, Math.round(Math.abs(distance) * 0.55)),
  );
  const startTime = performance.now();
  attachCancelListeners();

  const tick = (now: number) => {
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / scaledDuration);
    const eased = easeInOutQuart(progress);
    window.scrollTo(0, Math.round(startY + distance * eased));

    if (progress < 1) {
      activeRafId = window.requestAnimationFrame(tick);
    } else {
      activeRafId = null;
      detachCancelListeners();
    }
  };

  activeRafId = window.requestAnimationFrame(tick);
}

export function smoothScrollToElement(elementId: string, offsetPx = 88) {
  if (typeof window === 'undefined') return;
  const el = document.getElementById(elementId);
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - offsetPx;
  smoothScrollToY(top);
}
