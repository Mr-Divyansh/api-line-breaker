import { useEffect, useRef, useState } from 'react';
import { Menu, Siren, User, UserRound, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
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
  const trackRef = useRef<HTMLDivElement | null>(null);
  const ambPosRef = useRef<HTMLDivElement | null>(null);
  const ambFlipRef = useRef<HTMLDivElement | null>(null);

  // Scroll-synchronized navbar ambulance with smooth damped motion: starts far-left facing right, glides left-to-right on scroll down, reverses right-to-left on scroll up, and settles smoothly when scrolling stops.
  useEffect(() => {
    const trackEl = trackRef.current;
    const posEl = ambPosRef.current;
    const flipEl = ambFlipRef.current;
    if (!trackEl || !posEl || !flipEl) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let lastScrollY = window.scrollY || 0;
    let facingRight = true; // raw side image nose faces RIGHT, so scaleX(1) faces RIGHT
    let currentProgress = 0;
    let targetProgress = 0;
    let rafId: number | null = null;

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

    const step = () => {
      if (prefersReduced) {
        currentProgress = targetProgress;
        render(currentProgress);
        rafId = null;
        return;
      }

      const diff = targetProgress - currentProgress;
      currentProgress += diff * 0.12;

      if (Math.abs(diff) < 0.0005) {
        currentProgress = targetProgress;
        render(currentProgress);
        rafId = null;
        return;
      }

      render(currentProgress);
      rafId = window.requestAnimationFrame(step);
    };

    const kick = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    const handleScroll = () => {
      const y = window.scrollY || 0;
      const delta = y - lastScrollY;
      lastScrollY = y;

      if (delta > 0.5) {
        facingRight = true; // scrolling DOWN -> drive LEFT to RIGHT
      } else if (delta < -0.5) {
        facingRight = false; // scrolling UP -> reverse RIGHT to LEFT
      }
      if (y <= 2) {
        facingRight = true; // parked far-left facing right ready to go
      }

      targetProgress = computeTarget();
      kick();
    };

    const handleResize = () => {
      targetProgress = computeTarget();
      render(currentProgress);
    };

    targetProgress = computeTarget();
    currentProgress = targetProgress;
    render(currentProgress);

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [currentView]);

  const staffTarget: AppView = user
    ? user.role === 'Doctor'
      ? 'doctor'
      : 'reception'
    : 'login';

  const handleLink = (view: AppView, anchor?: string) => {
    setMobileOpen(false);
    onNavigate(view, anchor);
  };

  const navLinkClass = (active: boolean) =>
    `relative py-1.5 text-[14px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      active
        ? 'text-[#1677F2]'
        : 'text-[#0B1428]/85 hover:text-[#1677F2]'
    }`;

  return (
    <header
      className={
        floating
          ? 'fixed top-6 sm:top-7 left-0 right-0 z-40 px-3 sm:px-6 lg:px-8 pointer-events-none'
          : 'sticky top-0 z-40 bg-[#F4F7FC]/92 backdrop-blur-md px-3 sm:px-6 lg:px-8 pt-6 sm:pt-7 pb-3 border-b border-slate-200/80'
      }
    >
      <div className="relative max-w-7xl mx-auto pointer-events-auto">
        {/* Miniature Indian Maruti Omni ambulance synchronized directly with scrolling along the top edge of the navbar */}
        <div
          ref={trackRef}
          aria-hidden="true"
          className="absolute left-3 right-3 bottom-full h-[28px] sm:h-[32px] pointer-events-none select-none overflow-hidden z-10"
        >
          {/* Subtle micro road line hugging the top edge of the navbar */}
          <div className="absolute left-0 right-0 bottom-0 h-[1.5px] bg-gradient-to-r from-[#FF8A1F]/30 via-[#FF8A1F]/55 to-[#FF8A1F]/30" />

          {/* Scroll-driven horizontal wrapper clamped strictly within [0, maxX] */}
          <div
            ref={ambPosRef}
            className="absolute bottom-0 left-0 w-[44px] sm:w-[50px] will-change-transform"
          >
            {/* Mirrored orientation wrapper: scaleX(1) faces RIGHT, scaleX(-1) faces LEFT */}
            <div
              ref={ambFlipRef}
              className="relative w-full origin-center transition-transform duration-200 ease-out"
              style={{ transform: 'scaleX(1)' }}
            >
              {/* Soft ground contact shadow under the wheels */}
              <span className="absolute left-[12%] right-[12%] bottom-[0.5px] h-[3px] rounded-full bg-[#0B1428]/35 blur-[2px]" />
              {/* Subtle steady emergency lightbar tint halos */}
              <span className="absolute top-[4%] left-[44%] w-[18%] h-[18%] rounded-full bg-[#F52235]/55 blur-[3px]" />
              <span className="absolute top-[4%] left-[58%] w-[18%] h-[18%] rounded-full bg-[#1677F2]/55 blur-[3px]" />
              {/* Extracted side-view Indian Maruti Omni cutout */}
              <img
                src={uploadedOmniSide}
                alt=""
                draggable={false}
                className="relative block w-full h-auto drop-shadow-[0_1px_2px_rgba(11,20,40,0.28)]"
              />
            </div>
          </div>
        </div>

        <div className="relative z-20 bg-white/95 backdrop-blur-xl border border-slate-200/70 rounded-2xl shadow-[0_12px_36px_rgba(11,20,40,0.16)] px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Left: Brand Logo */}
          <button
            type="button"
            onClick={() => handleLink('home')}
            className="whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1677F2] rounded-lg"
          >
            <BrandLogo size="md" />
          </button>

          {/* Center: Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-7"
          >
            <button
              type="button"
              onClick={() => handleLink('home')}
              className={navLinkClass(currentView === 'home')}
            >
              Home
              {currentView === 'home' && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2.5px] rounded-full bg-[#1677F2]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleLink('find-place')}
              className={navLinkClass(currentView === 'find-place')}
            >
              Find Place
              {currentView === 'find-place' && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2.5px] rounded-full bg-[#1677F2]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleLink('track')}
              className={navLinkClass(currentView === 'track')}
            >
              Track Token
              {currentView === 'track' && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2.5px] rounded-full bg-[#1677F2]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleLink('emergency')}
              className={`relative py-1.5 inline-flex items-center gap-1.5 text-[14px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentView === 'emergency'
                  ? 'text-[#D91629]'
                  : 'text-[#F52235] hover:text-[#D91629]'
              }`}
            >
              <Siren className="w-4 h-4 shrink-0" strokeWidth={2.2} />
              Emergency
              {currentView === 'emergency' && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2.5px] rounded-full bg-[#F52235]" />
              )}
            </button>
          </nav>

          {/* Right: Staff & Patient Actions Only (No Admin) */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleLink(staffTarget)}
              className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-[#0B1428] bg-white border border-[#102B56]/22 rounded-xl hover:bg-[#F4F7FC] hover:border-[#102B56]/45 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2]"
            >
              <User className="w-4 h-4 shrink-0 text-[#102B56]" strokeWidth={2} />
              {user ? 'Staff Portal' : 'Login as Staff'}
            </button>

            <button
              type="button"
              onClick={() => handleLink('track')}
              className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-white bg-[#102B56] rounded-xl shadow-[0_6px_18px_rgba(11,20,40,0.24)] hover:bg-[#0B1428] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2]"
            >
              <UserRound className="w-4 h-4 shrink-0" strokeWidth={2} />
              Login as Patient
            </button>
          </div>

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="lg:hidden p-2 rounded-xl text-[#0B1428] hover:bg-[#F4F7FC] transition-colors cursor-pointer shrink-0"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="lg:hidden mt-2 bg-white/97 backdrop-blur-xl border border-slate-200/80 rounded-2xl shadow-[0_14px_34px_rgba(11,20,40,0.18)] p-4 space-y-1">
            <button
              type="button"
              onClick={() => handleLink('home')}
              className={`block w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                currentView === 'home' ? 'bg-[#EBF4FF] text-[#1677F2]' : 'text-[#0B1428] hover:bg-[#F4F7FC]'
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleLink('find-place')}
              className={`block w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                currentView === 'find-place' ? 'bg-[#EBF4FF] text-[#1677F2]' : 'text-[#0B1428] hover:bg-[#F4F7FC]'
              }`}
            >
              Find Place
            </button>
            <button
              type="button"
              onClick={() => handleLink('track')}
              className={`block w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                currentView === 'track' ? 'bg-[#EBF4FF] text-[#1677F2]' : 'text-[#0B1428] hover:bg-[#F4F7FC]'
              }`}
            >
              Track Token
            </button>
            <button
              type="button"
              onClick={() => handleLink('emergency')}
              className="flex items-center gap-2 w-full text-left px-3 py-2.5 rounded-xl text-sm font-bold text-[#F52235] hover:bg-red-50 transition-colors cursor-pointer"
            >
              <Siren className="w-4 h-4" />
              Emergency
            </button>

            <div className="pt-3 mt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleLink(staffTarget)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0B1428] bg-white border border-[#102B56]/22 rounded-xl hover:bg-[#F4F7FC] cursor-pointer"
              >
                <User className="w-4 h-4 text-[#102B56]" />
                {user ? 'Staff Portal' : 'Login as Staff'}
              </button>
              <button
                type="button"
                onClick={() => handleLink('track')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#102B56] hover:bg-[#0B1428] rounded-xl cursor-pointer"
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
