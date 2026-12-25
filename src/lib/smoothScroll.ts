// Lightweight, accessible smooth-scrolling utility with:
// 1) Programmatic silky eased scroll (smoothScrollToY / smoothScrollToElement)
// 2) Optional desktop mouse-wheel momentum glide (enableSmoothWheelScroll)
//    that softens notched wheel jumps without fighting touchpads, modals,
//    inner scroll panels, or prefers-reduced-motion.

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
    window.scrollTo({ top: startY + distance * eased, behavior: 'instant' as ScrollBehavior });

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

function hasScrollableAncestor(target: EventTarget | null, deltaY: number): boolean {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    const canScroll =
      (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      node.scrollHeight > node.clientHeight + 2;
    if (canScroll) {
      if (deltaY < 0 && node.scrollTop > 0) return true;
      if (deltaY > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1) return true;
    }
    if (node.getAttribute('role') === 'dialog') return true;
    node = node.parentElement;
  }
  return false;
}

/**
 * Enables silky inertial mouse-wheel scrolling on desktop browsers.
 * Returns a cleanup function. Safely skips touch devices, reduced-motion,
 * zoom gestures (ctrl/meta), and inner scrollable containers.
 */
export function enableSmoothWheelScroll(): () => void {
  if (typeof window === 'undefined') return () => {};
  if (prefersReducedMotion()) return () => {};
  if (window.matchMedia?.('(pointer: coarse)').matches) return () => {};

  let targetY = window.scrollY;
  let currentY = window.scrollY;
  let rafId: number | null = null;
  let lastTs: number | null = null;
  let active = false;

  const getMaxScroll = () =>
    Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

  const stop = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    active = false;
    lastTs = null;
  };

  const tick = (ts: number) => {
    const dtSec =
      lastTs === null ? 1 / 60 : Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    // Frame-rate-independent velvety glide
    const alpha = 1 - Math.exp(-9.2 * dtSec);
    const diff = targetY - currentY;
    currentY += diff * alpha;

    window.scrollTo({ top: currentY, behavior: 'instant' as ScrollBehavior });

    if (Math.abs(diff) < 0.45) {
      window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
      currentY = targetY;
      stop();
      return;
    }

    rafId = window.requestAnimationFrame(tick);
  };

  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (Math.abs(e.deltaY) < 1) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (hasScrollableAncestor(e.target, e.deltaY)) return;

    const maxScroll = getMaxScroll();
    if (maxScroll <= 0) return;

    e.preventDefault();

    if (!active) {
      currentY = window.scrollY;
      targetY = window.scrollY;
    }

    // Gentle step normalization so hard mouse-wheel ticks glide smoothly instead of jumping
    const multiplier = e.deltaMode === 1 ? 28 : e.deltaMode === 2 ? window.innerHeight * 0.85 : 0.85;
    const step = Math.max(-220, Math.min(220, e.deltaY * multiplier));
    targetY = Math.max(0, Math.min(maxScroll, targetY + step));

    if (!active) {
      active = true;
      lastTs = null;
      rafId = window.requestAnimationFrame(tick);
    }
  };

  const syncFromExternal = () => {
    if (!active) {
      currentY = window.scrollY;
      targetY = window.scrollY;
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (
      ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)
    ) {
      stop();
    }
  };

  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('scroll', syncFromExternal, { passive: true });
  window.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('mousedown', stop, { passive: true });
  window.addEventListener('keydown', onKeyDown, { passive: true });

  return () => {
    stop();
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('scroll', syncFromExternal);
    window.removeEventListener('touchstart', stop);
    window.removeEventListener('mousedown', stop);
    window.removeEventListener('keydown', onKeyDown);
  };
}
