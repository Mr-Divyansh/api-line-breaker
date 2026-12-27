import { useEffect, useRef, useState } from 'react';
import { LogIn, Menu, Siren, UserCheck, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';
import { getDashboardViewForRole } from '../lib/authValidation';
import type { AppView } from '../lib/format';
import type { ThemeMode } from '../lib/theme';
import type { AuthUser } from '../types';
import uploadedOmniSide from '../assets/images/uploaded_omni_side.png';

interface PublicHeaderProps {
  currentView: AppView;
  user: AuthUser | null;
  theme: ThemeMode;
  onToggleTheme: (next?: ThemeMode) => void;
  onNavigate: (view: AppView, anchor?: string) => void;
  floating?: boolean;
}

export function PublicHeader({
  currentView,
  user,
  theme,
  onToggleTheme,
  onNavigate,
  floating = false,
}: PublicHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const scrolledRef = useRef(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const ambPosRef = useRef<HTMLDivElement | null>(null);
  const ambFlipRef = useRef<HTMLDivElement | null>(null);

  const isDark = theme === 'dark';

  // Crisp, zero-lag navbar ambulance riding on a sleek black asphalt road strip:
  // - Scroll DOWN: smoothly drives LEFT -> RIGHT facing RIGHT (scaleX(1))
  // - Scroll UP: smoothly turns to face LEFT (scaleX(-1)) and glides RIGHT -> LEFT
  // - Uses tight exponential tracking (24/s) so it never double-lags behind smooth wheel scroll
  // - Guards setScrolled via ref so scroll events cause zero wasted React re-renders
  useEffect(() => {
    const syncScrolled = (y: number) => {
      const next = y > 24;
      if (next !== scrolledRef.current) {
        scrolledRef.current = next;
        setScrolled(next);
      }
    };

    if (!floating) {
      const onSimpleScroll = () => syncScrolled(window.scrollY || 0);
      onSimpleScroll();
      window.addEventListener('scroll', onSimpleScroll, { passive: true });
      return () => window.removeEventListener('scroll', onSimpleScroll);
    }

    const trackEl = trackRef.current;
    const posEl = ambPosRef.current;
    const flipEl = ambFlipRef.current;
    if (!trackEl || !posEl || !flipEl) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let lastScrollY = window.scrollY || 0;
    let facingRight = true;
    let currentProgress = 0;
    let targetProgress = 0;
    let currentTiltDeg = 0;
    let rafId: number | null = null;
    let lastTs: number | null = null;
    let cachedMaxX = Math.max(0, trackEl.clientWidth - posEl.offsetWidth);
    let cachedMaxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight,
    );

    const syncGeometry = () => {
      cachedMaxX = Math.max(0, trackEl.clientWidth - posEl.offsetWidth);
      cachedMaxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
    };

    const computeTarget = () =>
      prefersReduced
        ? 0
        : Math.max(0, Math.min(1, (window.scrollY || 0) / cachedMaxScroll));

    const render = (progress: number, tiltDeg: number) => {
      const x = cachedMaxX * progress;
      const bounceY = prefersReduced ? 0 : Math.abs(tiltDeg) * -0.18;
      posEl.style.transform = `perspective(420px) translate3d(${x.toFixed(2)}px, ${bounceY.toFixed(2)}px, 0) rotateZ(${tiltDeg.toFixed(2)}deg)`;
      flipEl.style.transform = `scaleX(${facingRight ? 1 : -1})`;
    };

    const step = (ts: number) => {
      if (document.hidden) {
        rafId = null;
        lastTs = null;
        return;
      }

      if (prefersReduced) {
        currentProgress = targetProgress;
        currentTiltDeg = 0;
        render(currentProgress, 0);
        rafId = null;
        lastTs = null;
        return;
      }

      const dtSec =
        lastTs === null ? 1 / 60 : Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      // Crisp single-stage exponential tracking with velocity-coupled subtle 3D suspension lean
      const alpha = 1 - Math.exp(-26 * dtSec);
      const diff = targetProgress - currentProgress;
      currentProgress += diff * alpha;

      const rawVelTilt = Math.max(-2.6, Math.min(2.6, diff * 185 * (facingRight ? -1 : 1)));
      const tiltAlpha = 1 - Math.exp(-14 * dtSec);
      currentTiltDeg += (rawVelTilt - currentTiltDeg) * tiltAlpha;

      if (Math.abs(diff) < 0.00018 && Math.abs(currentTiltDeg) < 0.04) {
        currentProgress = targetProgress;
        currentTiltDeg = 0;
        render(currentProgress, 0);
        rafId = null;
        lastTs = null;
        return;
      }

      render(currentProgress, currentTiltDeg);
      rafId = window.requestAnimationFrame(step);
    };

    const kick = () => {
      if (document.hidden) return;
      if (rafId === null) {
        lastTs = null;
        rafId = window.requestAnimationFrame(step);
      }
    };

    const onScroll = () => {
      const y = window.scrollY || 0;
      const delta = y - lastScrollY;
      lastScrollY = y;

      syncScrolled(y);

      if (delta > 1.5) {
        facingRight = true;
      } else if (delta < -1.5) {
        facingRight = false;
      }
      if (y <= 3) {
        facingRight = true;
      }

      targetProgress = computeTarget();
      kick();
    };

    const onResize = () => {
      syncGeometry();
      targetProgress = computeTarget();
      render(currentProgress, currentTiltDeg);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
          lastTs = null;
        }
      } else {
        syncGeometry();
        targetProgress = computeTarget();
        currentProgress = targetProgress;
        currentTiltDeg = 0;
        render(currentProgress, 0);
      }
    };

    syncGeometry();
    targetProgress = computeTarget();
    currentProgress = targetProgress;
    syncScrolled(window.scrollY || 0);
    render(currentProgress, 0);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(onResize);
      ro.observe(trackEl);
      ro.observe(document.documentElement);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      ro?.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [currentView, floating]);

  useEffect(() => {
    setMobileOpen(false);
  }, [currentView]);

  const loginTarget: AppView = user ? getDashboardViewForRole(user.role) : 'login';

  const handleLink = (view: AppView, anchor?: string) => {
    setMobileOpen(false);
    onNavigate(view, anchor);
  };

  const navLinkClass = (active: boolean) =>
    `relative py-1.5 text-[14px] font-medium transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
      active
        ? 'text-[#0B1428] dark:text-white font-semibold'
        : 'text-[#475569] dark:text-slate-300 hover:text-[#0B1428] dark:hover:text-white'
    }`;

  return (
    <header
      className={
        floating
          ? 'fixed top-[31px] sm:top-[33px] left-0 right-0 z-40 px-3 sm:px-6 lg:px-8 pointer-events-none'
          : 'sticky top-0 z-40 bg-[#F4F7FC]/95 dark:bg-[#0B1220]/95 backdrop-blur-md px-3 sm:px-6 lg:px-8 py-3 border-b border-slate-200/80 dark:border-[#2B3B52] transition-colors duration-300'
      }
    >
      <div className="relative max-w-7xl mx-auto pointer-events-auto">
        {/* Thin subtle BLACK asphalt road strip + smooth 3D scroll-synced Omni ambulance */}
        {floating && (
          <div
            ref={trackRef}
            aria-hidden="true"
            className="absolute left-5 right-5 bottom-full h-[27px] sm:h-[29px] pointer-events-none select-none z-30"
          >
            {/* Thin minimal black asphalt strip — stays black with crisp white lane dashes in BOTH Light & Dark modes */}
            <div className="absolute left-0 right-0 bottom-0 h-[6px] sm:h-[7px] rounded-t-[4px] bg-[#06080D] border-t border-x border-[#2B3B52]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] overflow-hidden">
              <div
                className="w-full h-[1.5px] mt-[2px] sm:mt-[2.5px]"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(to right, rgba(248,250,252,0.82) 0 9px, transparent 9px 19px)',
                }}
              />
            </div>

            {/* 3D GPU-composited position & velocity-tilt wrapper */}
            <div
              ref={ambPosRef}
              className="absolute bottom-[4.5px] sm:bottom-[5px] left-0 w-[36px] sm:w-[42px] will-change-transform origin-bottom"
              style={{ transform: 'perspective(420px) translate3d(0, 0, 0)' }}
            >
              {/* Smooth horizontal direction flip: scaleX(1) faces RIGHT, scaleX(-1) faces LEFT */}
              <div
                ref={ambFlipRef}
                className="relative w-full origin-center will-change-transform"
                style={{
                  transform: 'scaleX(1)',
                  transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                {/* Ground contact shadow right beneath tyres */}
                <span className="absolute left-[10%] right-[10%] bottom-[0px] h-[2.5px] rounded-full bg-black/60" />
                <img
                  src={uploadedOmniSide}
                  alt=""
                  draggable={false}
                  decoding="async"
                  className="relative block w-full h-auto"
                />
              </div>
            </div>
          </div>
        )}

        <div
          className={`relative z-20 bg-white/96 dark:bg-[#111C2E]/96 backdrop-blur-xl rounded-[22px] sm:rounded-[26px] px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-6 transition-all duration-300 ${
            scrolled
              ? 'border border-slate-200/90 dark:border-[#2B3B52] shadow-[0_14px_36px_rgba(7,16,32,0.16)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.48)]'
              : 'border border-slate-200/75 dark:border-[#2B3B52]/90 shadow-[0_12px_32px_rgba(7,16,32,0.12)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.38)]'
          }`}
        >
          {/* Left: Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleLink('home')}
            className="whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1677F2] rounded-lg"
          >
            <BrandLogo size="md" inverted={isDark} />
          </button>

          {/* Center: Clean Single-Line Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-5 xl:gap-7"
          >
            <button
              type="button"
              onClick={() => handleLink('home')}
              className={navLinkClass(currentView === 'home')}
            >
              Home
              {currentView === 'home' && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#1677F2]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleLink('find-place')}
              className={navLinkClass(currentView === 'find-place')}
            >
              Find Place
              {currentView === 'find-place' && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#1677F2]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleLink('track')}
              className={navLinkClass(currentView === 'track')}
            >
              Track Token
              {currentView === 'track' && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#1677F2]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleLink('about')}
              className={navLinkClass(currentView === 'about')}
            >
              About
              {currentView === 'about' && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#1677F2]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleLink('developer')}
              className={navLinkClass(currentView === 'developer')}
            >
              Developer
              {currentView === 'developer' && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#1677F2]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleLink('emergency')}
              className={`relative py-1.5 inline-flex items-center gap-1.5 text-[14px] font-semibold transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                currentView === 'emergency'
                  ? 'text-[#D91629] dark:text-[#FF5A67]'
                  : 'text-[#DC2626] dark:text-[#F87171] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5]'
              }`}
            >
              <Siren className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
              Emergency
              {currentView === 'emergency' && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#DC2626] dark:bg-[#F87171]" />
              )}
            </button>
          </nav>

          {/* Right: Custom Square 16x16 Theme Toggle + Single Unified Login Button */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <ThemeToggle theme={theme} onToggleTheme={onToggleTheme} size="desktop" />

            <button
              type="button"
              onClick={() => handleLink(loginTarget)}
              aria-current={currentView === 'login' ? 'page' : undefined}
              className={`alb-btn-press inline-flex items-center gap-2 px-5 py-2.5 text-[13.5px] font-semibold rounded-full shadow-[0_6px_18px_rgba(10,37,88,0.22)] transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#55D6E8] ${
                currentView === 'login'
                  ? 'text-white bg-[#1677F2] hover:bg-[#1E88FF]'
                  : 'text-white bg-[#0A2558] hover:bg-[#0D3275] dark:bg-[#1677F2] dark:hover:bg-[#2585FF]'
              }`}
            >
              {user ? (
                <UserCheck className="w-4 h-4 shrink-0" strokeWidth={2.1} />
              ) : (
                <LogIn className="w-4 h-4 shrink-0" strokeWidth={2.1} />
              )}
              {user ? 'Staff Portal' : 'Login'}
            </button>
          </div>

          {/* Mobile: Compact Square Theme Toggle + Hamburger */}
          <div className="lg:hidden flex items-center gap-2 shrink-0">
            <ThemeToggle theme={theme} onToggleTheme={onToggleTheme} size="mobile" />

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl text-[#0B1428] dark:text-[#F3F6FC] hover:bg-slate-100 dark:hover:bg-[#1C2D45] transition-colors cursor-pointer shrink-0"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="alb-panel-enter lg:hidden mt-2 bg-white/98 dark:bg-[#1C2D45]/98 backdrop-blur-xl border border-slate-200/90 dark:border-[#2B3B52] rounded-2xl shadow-[0_18px_42px_rgba(7,16,32,0.16)] dark:shadow-[0_18px_42px_rgba(0,0,0,0.52)] p-3 space-y-1">
            {[
              { id: 'home' as AppView, label: 'Home' },
              { id: 'find-place' as AppView, label: 'Find Place' },
              { id: 'track' as AppView, label: 'Track Token' },
              { id: 'about' as AppView, label: 'About' },
              { id: 'developer' as AppView, label: 'Developer Profile' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleLink(item.id)}
                className={`flex items-center w-full text-left px-3.5 py-3 min-h-[44px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  currentView === item.id
                    ? 'bg-slate-100 dark:bg-white/10 text-[#0B1428] dark:text-white font-semibold'
                    : 'text-[#334155] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.06]'
                }`}
              >
                {item.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => handleLink('emergency')}
              className="flex items-center gap-2 w-full text-left px-3.5 py-3 min-h-[44px] rounded-xl text-sm font-semibold text-[#DC2626] dark:text-[#F87171] hover:bg-red-50 dark:hover:bg-red-950/35 transition-colors cursor-pointer"
            >
              <Siren className="w-4 h-4" />
              Emergency
            </button>

            <div className="pt-2.5 mt-2 border-t border-slate-100 dark:border-white/10">
              <button
                type="button"
                onClick={() => handleLink(loginTarget)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-sm font-semibold text-white bg-[#0A2558] hover:bg-[#0D3275] dark:bg-[#1677F2] dark:hover:bg-[#2585FF] rounded-full transition-colors cursor-pointer"
              >
                {user ? <UserCheck className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
                {user ? 'Staff Portal' : 'Login'}
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
