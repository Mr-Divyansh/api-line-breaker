import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { smoothScrollToY } from '../lib/smoothScroll';

/**
 * Unobtrusive floating return-to-top button that glides smoothly back to y=0.
 * Appears only after scrolling past 460px to keep above-the-fold UI calm.
 */
export function BackToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId: number | null = null;
    const check = () => {
      const next = (window.scrollY || 0) > 460;
      setVisible((prev) => (prev === next ? prev : next));
      rafId = null;
    };
    const onScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(check);
      }
    };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <button
      type="button"
      onClick={() => smoothScrollToY(0, 720)}
      aria-label="Back to top"
      tabIndex={visible ? 0 : -1}
      className={`alb-btn-press fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-30 w-11 h-11 rounded-full bg-[#0B1428]/92 text-white border border-white/18 shadow-[0_10px_24px_rgba(7,16,32,0.26)] hover:bg-[#1677F2] hover:border-[#38BDF8]/60 flex items-center justify-center transition-[opacity,transform,background-color,border-color] duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] ${
        visible
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 translate-y-3 pointer-events-none'
      }`}
    >
      <ArrowUp className="w-4.5 h-4.5" strokeWidth={2.3} />
    </button>
  );
}
