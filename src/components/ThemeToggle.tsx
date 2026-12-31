import React, { useRef } from 'react';
import { flushSync } from 'react-dom';
import { Moon, Sun } from 'lucide-react';
import {
  applyThemeToDocument,
  computeRevealRadius,
  getNextTheme,
  persistTheme,
  resolveToggleOrigin,
  type ThemeMode,
} from '../lib/theme';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggleTheme: (next: ThemeMode) => void;
  size?: 'desktop' | 'mobile' | 'compact';
  className?: string;
}

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
}

type DocumentWithVT = Document & {
  startViewTransition?: (cb: () => void) => ViewTransitionLike;
};

const REVEAL_DURATION_MS = 340;
const REVEAL_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Clean, modern Sun/Moon theme toggle button with smooth rotating icon transition.
 * Preserves the expanding circular View Transitions API reveal directly from the
 * clicked (clientX, clientY) point for both Light→Dark and Dark→Light transitions.
 */
export function ThemeToggle({
  theme,
  onToggleTheme,
  size = 'desktop',
  className = '',
}: ThemeToggleProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const transitioningRef = useRef(false);

  const isDark = theme === 'dark';
  const sizeClass =
    size === 'mobile' || size === 'compact'
      ? 'w-9 h-9 rounded-lg'
      : 'w-10 h-10 rounded-xl';

  const commitTheme = (next: ThemeMode) => {
    applyThemeToDocument(next);
    persistTheme(next);
    onToggleTheme(next);
  };

  const runFallbackReveal = (x: number, y: number, radius: number, next: ThemeMode) => {
    const overlay = document.createElement('div');
    overlay.setAttribute('aria-hidden', 'true');
    overlay.className = 'alb-theme-reveal-fallback';
    overlay.style.backgroundColor = next === 'dark' ? '#0B1220' : '#F4F7FC';
    overlay.style.clipPath = `circle(0px at ${x}px ${y}px)`;
    overlay.style.opacity = '0.96';
    document.body.appendChild(overlay);

    const anim = overlay.animate(
      [
        { clipPath: `circle(0px at ${x}px ${y}px)`, opacity: 0.96 },
        { clipPath: `circle(${radius}px at ${x}px ${y}px)`, opacity: 1 },
      ],
      {
        duration: REVEAL_DURATION_MS * 0.72,
        easing: REVEAL_EASING,
        fill: 'forwards',
      },
    );

    const finish = () => {
      commitTheme(next);
      const fade = overlay.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: 200, easing: 'ease-out', fill: 'forwards' },
      );
      fade.onfinish = () => {
        overlay.remove();
        transitioningRef.current = false;
      };
      fade.oncancel = () => {
        overlay.remove();
        transitioningRef.current = false;
      };
    };

    anim.onfinish = finish;
    anim.oncancel = () => {
      commitTheme(next);
      overlay.remove();
      transitioningRef.current = false;
    };
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (transitioningRef.current) return;

    const next = getNextTheme(theme);
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || typeof document === 'undefined') {
      commitTheme(next);
      return;
    }

    const rect = buttonRef.current?.getBoundingClientRect() ?? {
      left: e.clientX,
      top: e.clientY,
      width: 40,
      height: 40,
    };
    const { x, y } = resolveToggleOrigin(e.clientX, e.clientY, rect);
    const radius = computeRevealRadius(x, y, window.innerWidth, window.innerHeight);

    const doc = document as DocumentWithVT;

    if (typeof doc.startViewTransition === 'function') {
      transitioningRef.current = true;
      document.documentElement.dataset.themeTransition = 'active';
      try {
        const vt = doc.startViewTransition(() => {
          flushSync(() => {
            commitTheme(next);
          });
        });

        vt.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${radius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: REVEAL_DURATION_MS,
                easing: REVEAL_EASING,
                pseudoElement: '::view-transition-new(root)',
              },
            );
          })
          .catch(() => {
            // Safe fallback if view transition snapshot is interrupted
          });

        vt.finished
          .catch(() => {})
          .finally(() => {
            delete document.documentElement.dataset.themeTransition;
            transitioningRef.current = false;
          });
      } catch {
        delete document.documentElement.dataset.themeTransition;
        runFallbackReveal(x, y, radius, next);
      }
      return;
    }

    transitioningRef.current = true;
    runFallbackReveal(x, y, radius, next);
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleClick}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={isDark}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      data-theme-toggle=""
      className={`group relative inline-flex shrink-0 items-center justify-center overflow-hidden border transition-all duration-200 cursor-pointer select-none active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#38BDF8] ${sizeClass} ${
        isDark
          ? 'border-[#2B3D57] bg-[#111E33] text-[#FCD34D] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-[#38BDF8]/60 hover:bg-[#172844] hover:text-[#FDE68A]'
          : 'border-slate-200/90 bg-white text-[#123B66] shadow-[0_1px_2px_rgba(11,20,40,0.06)] hover:border-[#1677F2]/40 hover:bg-[#F1F6FD] hover:text-[#1677F2]'
      } ${className}`}
    >
      <span className="relative h-[18px] w-[18px]" aria-hidden="true">
        <Sun
          strokeWidth={2}
          className={`absolute inset-0 h-[18px] w-[18px] transition-all duration-300 ease-out ${
            isDark
              ? 'rotate-0 scale-100 opacity-100'
              : '-rotate-90 scale-50 opacity-0'
          }`}
        />
        <Moon
          strokeWidth={2}
          className={`absolute inset-0 h-[18px] w-[18px] transition-all duration-300 ease-out ${
            isDark
              ? 'rotate-90 scale-50 opacity-0'
              : 'rotate-0 scale-100 opacity-100'
          }`}
        />
      </span>
    </button>
  );
}
