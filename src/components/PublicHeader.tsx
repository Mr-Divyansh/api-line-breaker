import { useEffect, useRef, useState } from 'react';
import { Menu, Siren, User, UserRound, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { getDashboardViewForRole } from '../lib/authValidation';
import type { AppView } from '../lib/format';
import type { AuthUser } from '../types';
import uploadedOmniSide from '../assets/images/uploaded_omni_side.png';

interface PublicHeaderProps {
  currentView: AppView;
  user: AuthUser | null;
  onNavigate: (view: AppView, anchor?: string) => void;
  floating?: boolean;
}

export function PublicHeader({
  currentView,
  user,
  onNavigate,
  floating = false,
}: PublicHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const ambPosRef = useRef<HTMLDivElement | null>(null);
  const ambFlipRef = useRef<HTMLDivElement | null>(null);

  // Silky frame-rate-independent navbar ambulance riding on top of the header:
  // - Scroll DOWN (Home -> Footer): smoothly drives LEFT -> RIGHT facing RIGHT (scaleX(1))
  // - Scroll UP (Footer -> Home): smoothly rotates to face LEFT (scaleX(-1)) and glides RIGHT -> LEFT
  // - Uses sustained scroll hysteresis so tiny trackpad wobble never causes jittery flips.
  useEffect(() => {
    if (!floating) {
      const onSimpleScroll = () => setScrolled((window.scrollY || 0) > 24);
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
      const trackW = trackEl.clientWidth;
      const ambW = posEl.offsetWidth;
      const maxX = Math.max(0, trackW - ambW);
      const x = maxX * progress;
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

      // Velvety exponential easing locked consistently across 60/120/144Hz
      const alpha = 1 - Math.exp(-9.5 * dtSec);
      const diff = targetProgress - currentProgress;
      currentProgress += diff * alpha;

      if (Math.abs(diff) < 0.00025) {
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

      setScrolled(y > 24);

      // Clean hysteresis so micro trackpad jitter never flips the van randomly
      if (delta > 1.2) {
        facingRight = true;
      } else if (delta < -1.2) {
        facingRight = false;
      }
      if (y <= 3) {
        facingRight = true;
      }

      targetProgress = computeTarget();
      kick();
    };

    const onResize = () => {
      targetProgress = computeTarget();
      render(currentProgress);
    };

    targetProgress = computeTarget();
    currentProgress = targetProgress;
    setScrolled((window.scrollY || 0) > 24);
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

  const staffTarget: AppView = user ? getDashboardViewForRole(user.role) : 'login';

  const handleLink = (view: AppView, anchor?: string) => {
    setMobileOpen(false);
    onNavigate(view, anchor);
  };

  const navLinkClass = (active: boolean) =>
    `relative py-1.5 text-[14px] font-medium transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
      active
        ? 'text-[#0B1428] font-semibold'
        : 'text-[#475569] hover:text-[#0B1428]'
    }`;

  return (
    <header
      className={
        floating
          ? 'fixed top-[28px] sm:top-[30px] left-0 right-0 z-40 px-3 sm:px-6 lg:px-8 pointer-events-none'
          : 'sticky top-0 z-40 bg-[#F4F7FC]/95 backdrop-blur-md px-3 sm:px-6 lg:px-8 py-3 border-b border-slate-200/80'
      }
    >
      <div className="relative max-w-7xl mx-auto pointer-events-auto">
        {/* Smooth scroll-synchronized Maruti Omni ambulance riding ON TOP of the Home floating navbar */}
        {floating && (
          <div
            ref={trackRef}
            aria-hidden="true"
            className="absolute left-4 right-4 bottom-full h-[26px] sm:h-[28px] pointer-events-none select-none z-30"
          >
            {/* Subtle micro road rail sitting flush on the top edge of the navbar */}
            <div className="absolute left-0 right-0 bottom-0 h-[1.5px] rounded-full bg-gradient-to-r from-[#FF8A1F]/25 via-[#FF8A1F]/55 to-[#FF8A1F]/25" />

            {/* Smooth horizontal wrapper moving strictly left-to-right across the navbar */}
            <div
              ref={ambPosRef}
              className="absolute bottom-[-1px] left-0 w-[38px] sm:w-[44px] will-change-transform"
            >
              {/* Smooth horizontal turn flip: scaleX(1) faces RIGHT, scaleX(-1) faces LEFT */}
              <div
                ref={ambFlipRef}
                className="relative w-full origin-center"
                style={{
                  transform: 'scaleX(1)',
                  transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                {/* Soft ground shadow right beneath wheels */}
                <span className="absolute left-[12%] right-[12%] bottom-[1px] h-[3px] rounded-full bg-[#071020]/35 blur-[2px]" />
                {/* Subtle emergency lightbar tint halos */}
                <span className="absolute top-[5%] left-[44%] w-[16%] h-[16%] rounded-full bg-[#F52235]/55 blur-[2.5px]" />
                <span className="absolute top-[5%] left-[58%] w-[16%] h-[16%] rounded-full bg-[#1677F2]/55 blur-[2.5px]" />
                <img
                  src={uploadedOmniSide}
                  alt=""
                  draggable={false}
                  className="relative block w-full h-auto drop-shadow-[0_1px_2px_rgba(7,16,32,0.28)]"
                />
              </div>
            </div>
          </div>
        )}

        <div
          className={`relative z-20 bg-white/96 backdrop-blur-xl rounded-[22px] sm:rounded-[26px] px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8 transition-all duration-300 ${
            scrolled
              ? 'border border-slate-200/90 shadow-[0_14px_36px_rgba(7,16,32,0.16)]'
              : 'border border-slate-200/75 shadow-[0_12px_32px_rgba(7,16,32,0.12)]'
          }`}
        >
          {/* Left: Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleLink('home')}
            className="whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1677F2] rounded-lg"
          >
            <BrandLogo size="md" />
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
                  ? 'text-[#D91629]'
                  : 'text-[#DC2626] hover:text-[#B91C1C]'
              }`}
            >
              <Siren className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
              Emergency
              {currentView === 'emergency' && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#DC2626]" />
              )}
            </button>
          </nav>

          {/* Right: Classic Pill Actions */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleLink(staffTarget)}
              aria-current={currentView === 'login' ? 'page' : undefined}
              className={`alb-btn-press inline-flex items-center gap-2 px-4 sm:px-[18px] py-2 text-[13px] font-medium rounded-full shadow-[0_2px_8px_rgba(15,23,42,0.05)] transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] ${
                currentView === 'login'
                  ? 'text-[#1677F2] bg-[#EAF3FF] border border-[#1677F2]/40'
                  : 'text-[#1E293B] bg-white border border-slate-200/95 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <User
                className={`w-3.5 h-3.5 shrink-0 ${currentView === 'login' ? 'text-[#1677F2]' : 'text-[#334155]'}`}
                strokeWidth={2}
              />
              {user ? 'Staff Portal' : 'Login as Staff'}
            </button>

            <button
              type="button"
              onClick={() => handleLink('track')}
              className="alb-btn-press inline-flex items-center gap-2 px-4 sm:px-5 py-2 text-[13px] font-semibold text-white bg-[#0A2558] hover:bg-[#0D3275] rounded-full shadow-[0_6px_16px_rgba(10,37,88,0.24)] transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2]"
            >
              <UserRound className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              Login as Patient
            </button>
          </div>

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl text-[#0B1428] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="alb-panel-enter lg:hidden mt-2 bg-white/98 backdrop-blur-xl border border-slate-200/90 rounded-2xl shadow-[0_18px_42px_rgba(7,16,32,0.16)] p-3 space-y-1">
            <button
              type="button"
              onClick={() => handleLink('home')}
              className={`flex items-center w-full text-left px-3.5 py-3 min-h-[44px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                currentView === 'home' ? 'bg-slate-100 text-[#0B1428] font-semibold' : 'text-[#334155] hover:bg-slate-50'
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleLink('find-place')}
              className={`flex items-center w-full text-left px-3.5 py-3 min-h-[44px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                currentView === 'find-place' ? 'bg-slate-100 text-[#0B1428] font-semibold' : 'text-[#334155] hover:bg-slate-50'
              }`}
            >
              Find Place
            </button>
            <button
              type="button"
              onClick={() => handleLink('track')}
              className={`flex items-center w-full text-left px-3.5 py-3 min-h-[44px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                currentView === 'track' ? 'bg-slate-100 text-[#0B1428] font-semibold' : 'text-[#334155] hover:bg-slate-50'
              }`}
            >
              Track Token
            </button>
            <button
              type="button"
              onClick={() => handleLink('about')}
              className={`flex items-center w-full text-left px-3.5 py-3 min-h-[44px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                currentView === 'about' ? 'bg-slate-100 text-[#0B1428] font-semibold' : 'text-[#334155] hover:bg-slate-50'
              }`}
            >
              About
            </button>
            <button
              type="button"
              onClick={() => handleLink('developer')}
              className={`flex items-center w-full text-left px-3.5 py-3 min-h-[44px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                currentView === 'developer' ? 'bg-slate-100 text-[#0B1428] font-semibold' : 'text-[#334155] hover:bg-slate-50'
              }`}
            >
              Developer Profile
            </button>
            <button
              type="button"
              onClick={() => handleLink('emergency')}
              className="flex items-center gap-2 w-full text-left px-3.5 py-3 min-h-[44px] rounded-xl text-sm font-semibold text-[#DC2626] hover:bg-red-50 transition-colors cursor-pointer"
            >
              <Siren className="w-4 h-4" />
              Emergency
            </button>

            <div className="pt-2.5 mt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleLink(staffTarget)}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-sm font-medium text-[#0B1428] bg-white border border-slate-200 rounded-full hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <User className="w-4 h-4 text-[#475569]" />
                {user ? 'Staff Portal' : 'Login as Staff'}
              </button>
              <button
                type="button"
                onClick={() => handleLink('track')}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-sm font-semibold text-white bg-[#0A2558] hover:bg-[#0D3275] rounded-full transition-colors cursor-pointer"
              >
                <UserRound className="w-4 h-4" />
                Login as Patient
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
