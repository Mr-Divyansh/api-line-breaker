import { useCallback, useEffect, useRef, useState } from 'react';
import { LogIn, Siren, UserCheck } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { MobileNavDrawer } from './MobileNavDrawer';
import { ThemeToggle } from './ThemeToggle';
import { LanguageSelector } from './LanguageSelector';
import { useI18n } from '../i18n/I18nContext';
import { getDashboardViewForRole } from '../lib/authValidation';
import { createScrollDirectionState, updateScrollDirection } from '../lib/smoothScroll';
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
  const headerRef = useRef<HTMLElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const ambPosRef = useRef<HTMLDivElement | null>(null);
  const ambFlipRef = useRef<HTMLDivElement | null>(null);
  const { t } = useI18n();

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

    const dirState = createScrollDirectionState(window.scrollY || 0);
    let facingRight = true;
    let currentProgress = 0;
    let targetProgress = 0;
    let currentTiltDeg = 0;
    let rafId: number | null = null;
    let lastTs: number | null = null;
    let lastTransform = '';
    let lastFlip = '';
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
      const bounceY = prefersReduced ? 0 : Math.abs(tiltDeg) * -0.15;
      const nextTransform = `translate3d(${x.toFixed(1)}px, ${bounceY.toFixed(1)}px, 0) rotateZ(${tiltDeg.toFixed(2)}deg)`;
      if (nextTransform !== lastTransform) {
        lastTransform = nextTransform;
        posEl.style.transform = nextTransform;
      }
      const nextFlip = `scaleX(${facingRight ? 1 : -1})`;
      if (nextFlip !== lastFlip) {
        lastFlip = nextFlip;
        flipEl.style.transform = nextFlip;
      }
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

      // Crisp single-stage exponential tracking with subtle velocity-coupled lean
      const alpha = 1 - Math.exp(-28 * dtSec);
      const diff = targetProgress - currentProgress;
      currentProgress += diff * alpha;

      const rawVelTilt = Math.max(-2.2, Math.min(2.2, diff * 160 * (facingRight ? -1 : 1)));
      const tiltAlpha = 1 - Math.exp(-15 * dtSec);
      currentTiltDeg += (rawVelTilt - currentTiltDeg) * tiltAlpha;

      if (Math.abs(diff) < 0.0002 && Math.abs(currentTiltDeg) < 0.05) {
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
      syncScrolled(y);
      // Hysteresis prevents precision-touchpad micro-bounces from flipping the sprite
      facingRight = updateScrollDirection(dirState, y, 16);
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

    // Observe only the narrow track element (not documentElement) to avoid full-page reflows
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(onResize);
      ro.observe(trackEl);
    }

    // Re-sync max scroll height once images/lazy sections settle without polling
    const settleTimer = window.setTimeout(syncGeometry, 600);

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearTimeout(settleTimer);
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

  const handleCloseDrawer = useCallback((restoreFocus = false) => {
    setMobileOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => toggleBtnRef.current?.focus());
    }
  }, []);

  const navLinkClass = (active: boolean) =>
    `relative py-1.5 text-[14px] font-medium transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
      active
        ? 'text-[#0B1428] dark:text-white font-semibold'
        : 'text-[#475569] dark:text-slate-300 hover:text-[#0B1428] dark:hover:text-white'
    }`;

  return (
    <header
      ref={headerRef}
      className={
        floating
          ? 'fixed top-[31px] sm:top-[33px] left-0 right-0 z-[80] px-3 sm:px-6 lg:px-8 pointer-events-none'
          : 'sticky top-0 z-[80] bg-[#F4F7FC]/95 dark:bg-[#0B1220]/95 backdrop-blur-sm px-3 sm:px-6 lg:px-8 py-3 border-b border-slate-200/80 dark:border-[#2B3B52] transition-colors duration-200'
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
          ref={barRef}
          className={`relative z-20 bg-white/97 dark:bg-[#111C2E]/97 backdrop-blur-md rounded-[22px] sm:rounded-[26px] px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-6 transition-[border-color,box-shadow] duration-200 ${
            scrolled
              ? 'border border-slate-200/90 dark:border-[#2B3B52] shadow-[0_12px_30px_rgba(7,16,32,0.14)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.44)]'
              : 'border border-slate-200/75 dark:border-[#2B3B52]/90 shadow-[0_10px_26px_rgba(7,16,32,0.1)] dark:shadow-[0_10px_26px_rgba(0,0,0,0.34)]'
          }`}
        >
          {/* Left: Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleLink('home')}
            aria-label="API Line Breaker Home"
            className="whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1677F2] rounded-lg"
          >
            <BrandLogo size="md" inverted={isDark} />
          </button>

          {/* Center: Clean Single-Line Navigation Links */}
          <nav
            aria-label={t('nav.primaryNavAria')}
            className="hidden lg:flex items-center gap-4 xl:gap-6"
          >
            <button
              type="button"
              aria-current={currentView === 'home' ? 'page' : undefined}
              onClick={() => handleLink('home')}
              className={navLinkClass(currentView === 'home')}
            >
              {t('nav.home')}
              {currentView === 'home' && (
                <span aria-hidden="true" className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#1677F2]" />
              )}
            </button>

            <button
              type="button"
              aria-current={currentView === 'find-place' ? 'page' : undefined}
              onClick={() => handleLink('find-place')}
              className={navLinkClass(currentView === 'find-place')}
            >
              {t('nav.findPlace')}
              {currentView === 'find-place' && (
                <span aria-hidden="true" className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#1677F2]" />
              )}
            </button>

            <button
              type="button"
              aria-current={currentView === 'track' ? 'page' : undefined}
              onClick={() => handleLink('track')}
              className={navLinkClass(currentView === 'track')}
            >
              {t('nav.trackToken')}
              {currentView === 'track' && (
                <span aria-hidden="true" className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#1677F2]" />
              )}
            </button>

            <button
              type="button"
              aria-current={currentView === 'about' ? 'page' : undefined}
              onClick={() => handleLink('about')}
              className={navLinkClass(currentView === 'about')}
            >
              {t('nav.about')}
              {currentView === 'about' && (
                <span aria-hidden="true" className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#1677F2]" />
              )}
            </button>

            <button
              type="button"
              aria-current={currentView === 'developer' ? 'page' : undefined}
              onClick={() => handleLink('developer')}
              className={navLinkClass(currentView === 'developer')}
            >
              {t('nav.developer')}
              {currentView === 'developer' && (
                <span aria-hidden="true" className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#1677F2]" />
              )}
            </button>

            <button
              type="button"
              aria-current={currentView === 'emergency' ? 'page' : undefined}
              onClick={() => handleLink('emergency')}
              className={`relative py-1.5 inline-flex items-center gap-1.5 text-[14px] font-semibold transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                currentView === 'emergency'
                  ? 'text-[#D91629] dark:text-[#FF5A67]'
                  : 'text-[#DC2626] dark:text-[#F87171] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5]'
              }`}
            >
              <Siren aria-hidden="true" className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
              {t('nav.emergency')}
              {currentView === 'emergency' && (
                <span aria-hidden="true" className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#DC2626] dark:bg-[#F87171]" />
              )}
            </button>
          </nav>

          {/* Right: Language Selector + Custom Square 16x16 Theme Toggle + Single Unified Login Button */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            <LanguageSelector variant="desktop" />
            <ThemeToggle theme={theme} onToggleTheme={onToggleTheme} size="desktop" />

            <button
              type="button"
              onClick={() => handleLink(loginTarget)}
              aria-current={currentView === 'login' ? 'page' : undefined}
              className={`alb-btn-press inline-flex items-center gap-2 px-4 xl:px-5 py-2.5 text-[13.5px] font-semibold rounded-full shadow-[0_6px_18px_rgba(10,37,88,0.22)] transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#55D6E8] ${
                currentView === 'login'
                  ? 'text-white bg-[#1677F2] hover:bg-[#1E88FF]'
                  : 'text-white bg-[#0A2558] hover:bg-[#0D3275] dark:bg-[#1677F2] dark:hover:bg-[#2585FF]'
              }`}
            >
              {user ? (
                <UserCheck aria-hidden="true" className="w-4 h-4 shrink-0" strokeWidth={2.1} />
              ) : (
                <LogIn aria-hidden="true" className="w-4 h-4 shrink-0" strokeWidth={2.1} />
              )}
              {user ? (user.role === 'Patient' ? t('nav.patientPortal') : t('nav.staffPortal')) : t('nav.login')}
            </button>
          </div>

          {/* Mobile: Compact Language Selector + Square Theme Toggle + Single Morphing Menu Toggle */}
          <div className="lg:hidden flex items-center gap-1.5 shrink-0">
            <LanguageSelector variant="mobile" />
            <ThemeToggle theme={theme} onToggleTheme={onToggleTheme} size="mobile" />

            <button
              ref={toggleBtnRef}
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? t('nav.closeMenu') : t('nav.openMenu')}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
              className="alb-menu-toggle inline-flex items-center justify-center w-10 h-10 rounded-xl text-[#0B1428] dark:text-[#F3F6FC] hover:bg-slate-100 dark:hover:bg-[#1C2D45] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#55D6E8]"
            >
              <span
                aria-hidden="true"
                className="alb-menu-icon"
                data-open={mobileOpen ? 'true' : 'false'}
              >
                <span className="alb-menu-bar alb-menu-bar-top" />
                <span className="alb-menu-bar alb-menu-bar-mid" />
                <span className="alb-menu-bar alb-menu-bar-bot" />
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Right-side interruptible sliding navigation panel (icons only inside mobile panel) */}
      <MobileNavDrawer
        id="mobile-nav-drawer"
        open={mobileOpen}
        currentView={currentView}
        user={user}
        loginTarget={loginTarget}
        floating={floating}
        headerRef={headerRef}
        anchorRef={floating ? barRef : headerRef}
        onClose={handleCloseDrawer}
        onSelect={(view) => handleLink(view)}
      />
    </header>
  );
}
