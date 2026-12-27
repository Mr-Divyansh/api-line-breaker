import { useEffect, useRef, useState } from 'react';
import { LogIn, Menu, Moon, Siren, Sun, UserCheck, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { getDashboardViewForRole } from '../lib/authValidation';
import type { AppView } from '../lib/format';
import type { ThemeMode } from '../lib/theme';
import type { AuthUser } from '../types';
import uploadedOmniSide from '../assets/images/uploaded_omni_side.png';

interface PublicHeaderProps {
  currentView: AppView;
  user: AuthUser | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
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
    let rafId: number | null = null;
    let lastTs: number | null = null;
    let cachedMaxX = Math.max(0, trackEl.clientWidth - posEl.offsetWidth);

    const computeTarget = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      return prefersReduced
        ? 0
        : Math.max(0, Math.min(1, (window.scrollY || 0) / maxScroll));
    };

    const render = (progress: number) => {
      const x = cachedMaxX * progress;
      posEl.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
      flipEl.style.transform = `scaleX(${facingRight ? 1 : -1})`;
    };

    const step = (ts: number) => {
      if (prefersReduced) {
        currentProgress = targetProgress;
        render(currentProgress);
        rafId = null;
        lastTs = null;
        return;
      }

      const dtSec =
        lastTs === null ? 1 / 60 : Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      // High-response frame-rate-independent glide to eliminate double-damping lag
      const alpha = 1 - Math.exp(-24 * dtSec);
      const diff = targetProgress - currentProgress;
      currentProgress += diff * alpha;

      if (Math.abs(diff) < 0.0002) {
        currentProgress = targetProgress;
        render(currentProgress);
        rafId = null;
        lastTs = null;
        return;
      }

      render(currentProgress);
      rafId = window.requestAnimationFrame(step);
    };

    const kick = () => {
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
      cachedMaxX = Math.max(0, trackEl.clientWidth - posEl.offsetWidth);
      targetProgress = computeTarget();
      render(currentProgress);
    };

    targetProgress = computeTarget();
    currentProgress = targetProgress;
    syncScrolled(window.scrollY || 0);
    render(currentProgress);

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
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
          ? 'fixed top-[32px] sm:top-[34px] left-0 right-0 z-40 px-3 sm:px-6 lg:px-8 pointer-events-none'
          : 'sticky top-0 z-40 bg-[#F4F7FC]/95 dark:bg-[#060D1B]/95 backdrop-blur-md px-3 sm:px-6 lg:px-8 py-3 border-b border-slate-200/80 dark:border-white/10 transition-colors duration-300'
      }
    >
      <div className="relative max-w-7xl mx-auto pointer-events-auto">
        {/* Sleek BLACK asphalt road + zero-lag scroll-synchronized Omni ambulance on top of the Home navbar */}
        {floating && (
          <div
            ref={trackRef}
            aria-hidden="true"
            className="absolute left-4 right-4 bottom-full h-[29px] sm:h-[31px] pointer-events-none select-none z-30"
          >
            {/* Black asphalt road strip sitting flush on the top edge of the navbar */}
            <div className="absolute left-0 right-0 bottom-0 h-[7px] sm:h-[8px] rounded-t-md bg-[#090D14] border-t border-[#273244] shadow-[0_-1px_4px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.08)] overflow-hidden">
              <div
                className="w-full h-[1.5px] mt-[2.5px] sm:mt-[3px] opacity-80"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(to right, rgba(248,250,252,0.75) 0 10px, transparent 10px 20px)',
                }}
              />
            </div>

            {/* Horizontal position wrapper — strictly compositor-only translate3d */}
            <div
              ref={ambPosRef}
              className="absolute bottom-[5px] sm:bottom-[6px] left-0 w-[38px] sm:w-[44px] will-change-transform"
              style={{ transform: 'translate3d(0, 0, 0)' }}
            >
              {/* Smooth horizontal turn flip: scaleX(1) faces RIGHT, scaleX(-1) faces LEFT */}
              <div
                ref={ambFlipRef}
                className="relative w-full origin-center will-change-transform"
                style={{
                  transform: 'scaleX(1)',
                  transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                {/* Ground contact shadow right beneath tyres */}
                <span className="absolute left-[10%] right-[10%] bottom-[0px] h-[3px] rounded-full bg-black/55" />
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
          className={`relative z-20 bg-white/96 dark:bg-[#0B1428]/95 backdrop-blur-xl rounded-[22px] sm:rounded-[26px] px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-6 transition-all duration-300 ${
            scrolled
              ? 'border border-slate-200/90 dark:border-white/15 shadow-[0_14px_36px_rgba(7,16,32,0.16)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.45)]'
              : 'border border-slate-200/75 dark:border-white/12 shadow-[0_12px_32px_rgba(7,16,32,0.12)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.35)]'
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

          {/* Right: Working Theme Toggle + Single Unified Login Button */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={isDark}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="alb-btn-press inline-flex items-center justify-center w-10 h-10 rounded-full border border-slate-200/95 dark:border-white/15 bg-slate-50/90 dark:bg-white/[0.07] text-[#334155] dark:text-[#FDE68A] hover:bg-slate-100 dark:hover:bg-white/[0.14] hover:border-slate-300 dark:hover:border-white/30 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2]"
            >
              {isDark ? (
                <Sun className="w-4.5 h-4.5" strokeWidth={2.1} />
              ) : (
                <Moon className="w-4.5 h-4.5" strokeWidth={2.1} />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleLink(loginTarget)}
              aria-current={currentView === 'login' ? 'page' : undefined}
              className={`alb-btn-press inline-flex items-center gap-2 px-5 py-2.5 text-[13.5px] font-semibold rounded-full shadow-[0_6px_18px_rgba(10,37,88,0.22)] transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] ${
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

          {/* Mobile: Compact Theme Toggle + Hamburger */}
          <div className="lg:hidden flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={isDark}
              className="inline-flex items-center justify-center w-9.5 h-9.5 rounded-full border border-slate-200/90 dark:border-white/15 bg-slate-50 dark:bg-white/[0.08] text-[#334155] dark:text-[#FDE68A] hover:bg-slate-100 dark:hover:bg-white/[0.14] transition-colors cursor-pointer"
            >
              {isDark ? (
                <Sun className="w-4 h-4" strokeWidth={2.1} />
              ) : (
                <Moon className="w-4 h-4" strokeWidth={2.1} />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl text-[#0B1428] dark:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="alb-panel-enter lg:hidden mt-2 bg-white/98 dark:bg-[#0B1428]/98 backdrop-blur-xl border border-slate-200/90 dark:border-white/15 rounded-2xl shadow-[0_18px_42px_rgba(7,16,32,0.16)] dark:shadow-[0_18px_42px_rgba(0,0,0,0.5)] p-3 space-y-1">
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
