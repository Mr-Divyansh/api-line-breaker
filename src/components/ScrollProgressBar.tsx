import { useEffect, useRef } from 'react';

/**
 * Compositor-only (scaleX) reading progress hairline fixed to the top of the viewport.
 * Runs via passive scroll + rAF with zero React re-renders during scroll.
 */
export function ScrollProgressBar() {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = barRef.current;
    if (!el || typeof window === 'undefined') return;

    let rafId: number | null = null;

    const update = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const progress = Math.max(0, Math.min(1, (window.scrollY || 0) / maxScroll));
      el.style.transform = `scaleX(${progress.toFixed(4)})`;
      el.style.opacity = progress > 0.005 ? '1' : '0';
      rafId = null;
    };

    const onScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-[2.5px] z-50 pointer-events-none"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-gradient-to-r from-[#1677F2] via-[#22D3EE] to-[#FF8A1F] will-change-transform transition-opacity duration-200"
        style={{ transform: 'scaleX(0)', opacity: 0 }}
      />
    </div>
  );
}
