import React, { useRef, useState } from 'react';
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

const GRID_CELLS = 16;

// Precomputed 15 internal gridline positions inside a 16x16 square SVG viewBox
const GRID_LINE_POSITIONS = Array.from({ length: GRID_CELLS - 1 }, (_, i) => i + 1);

const REVEAL_DURATION_MS = 560;
const REVEAL_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Custom square Theme Toggle containing a delicate 16×16 miniature grid.
 * Triggers an expanding circular reveal across the entire viewport directly
 * from the exact clicked (clientX, clientY) point for both Light→Dark and
 * Dark→Light transitions.
 */
export function ThemeToggle({
  theme,
  onToggleTheme,
  size = 'desktop',
  className = '',
}: ThemeToggleProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const transitioningRef = useRef(false);
  const [pulseKey, setPulseKey] = useState(0);

  const isDark = theme === 'dark';
  const sizeClass =
    size === 'mobile'
      ? 'w-9 h-9 rounded-[9px]'
      : size === 'compact'
        ? 'w-9 h-9 rounded-[9px]'
        : 'w-10 h-10 rounded-[10px]';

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

    setPulseKey((k) => k + 1);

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
      className={`group relative inline-flex shrink-0 items-center justify-center overflow-hidden border transition-all duration-200 cursor-pointer select-none active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#55D6E8] ${sizeClass} ${
        isDark
          ? 'border-[#2B3B52] bg-[#111C2E] text-[#F6C66A] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_4px_14px_rgba(0,0,0,0.28)] hover:border-[#55D6E8]/70 hover:bg-[#16243A]'
          : 'border-slate-200/95 bg-[#F4F7FC] text-[#102B56] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_2px_8px_rgba(11,20,40,0.08)] hover:border-[#1677F2]/45 hover:bg-[#EAF3FF]'
      } ${className}`}
    >
      {/* Subtle 16×16 miniature square grid texture */}
      <svg
        viewBox={`0 0 ${GRID_CELLS} ${GRID_CELLS}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200 ${
          isDark
            ? 'opacity-45 group-hover:opacity-70'
            : 'opacity-50 group-hover:opacity-80'
        }`}
      >
        <g
          stroke={isDark ? '#55D6E8' : '#1677F2'}
          strokeWidth="0.065"
          strokeOpacity={isDark ? '0.42' : '0.28'}
          shapeRendering="crispEdges"
        >
          {GRID_LINE_POSITIONS.map((pos) => (
            <React.Fragment key={pos}>
              <line x1={pos} y1="0" x2={pos} y2={GRID_CELLS} />
              <line x1="0" y1={pos} x2={GRID_CELLS} y2={pos} />
            </React.Fragment>
          ))}
        </g>
        {/* Tiny corner accent tiles to give the 16×16 matrix subtle architectural character */}
        <rect
          x="1"
          y="1"
          width="1"
          height="1"
          fill={isDark ? '#55D6E8' : '#1677F2'}
          opacity={isDark ? '0.42' : '0.25'}
        />
        <rect
          x="14"
          y="14"
          width="1"
          height="1"
          fill={isDark ? '#FFAA5C' : '#FF8A1F'}
          opacity={isDark ? '0.55' : '0.32'}
        />
      </svg>

      {/* Subtle tap feedback ripple */}
      {pulseKey > 0 && (
        <span
          key={pulseKey}
          aria-hidden="true"
          className="alb-toggle-ripple pointer-events-none absolute inset-0"
        />
      )}

      {/* Clean crisp icon backing badge so glyph reads razor sharp above the 16×16 grid */}
      <span
        className={`relative z-10 flex h-[22px] w-[22px] items-center justify-center rounded-[5px] transition-transform duration-300 group-hover:scale-105 ${
          isDark
            ? 'bg-[#0B1220]/75 text-[#F6C66A] ring-1 ring-[#2B3B52]/70'
            : 'bg-white/82 text-[#102B56] ring-1 ring-slate-200/80'
        }`}
      >
        {isDark ? (
          <Sun className="h-3.5 w-3.5" strokeWidth={2.2} />
        ) : (
          <Moon className="h-3.5 w-3.5" strokeWidth={2.2} />
        )}
      </span>
    </button>
  );
}
