import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronRight,
  Code2,
  Home,
  Info,
  LogIn,
  MapPin,
  Siren,
  Ticket,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import type { AppView } from '../lib/format';
import type { AuthUser } from '../types';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/en';
import { LanguageSelector } from './LanguageSelector';

interface MobileNavDrawerProps {
  id: string;
  open: boolean;
  currentView: AppView;
  user: AuthUser | null;
  loginTarget: AppView;
  floating: boolean;
  headerRef: React.RefObject<HTMLElement | null>;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: (restoreFocus?: boolean) => void;
  onSelect: (view: AppView) => void;
}

interface NavItem {
  id: AppView;
  labelKey: TranslationKey;
  icon: LucideIcon;
}

const PRIMARY_ITEMS: NavItem[] = [
  { id: 'home', labelKey: 'nav.home', icon: Home },
  { id: 'find-place', labelKey: 'nav.findPlace', icon: MapPin },
  { id: 'track', labelKey: 'nav.trackToken', icon: Ticket },
  { id: 'about', labelKey: 'nav.about', icon: Info },
  { id: 'developer', labelKey: 'nav.developerProfile', icon: Code2 },
];

const SLIDE_DURATION_MS = 260;
const SLIDE_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Right-side interruptible mobile navigation panel with Web Animations API reversal.
 * Uses a single persistent running Animation per element so rapid consecutive taps
 * call Animation.reverse() from the current intermediate position with zero restarts.
 */
export function MobileNavDrawer({
  id,
  open,
  currentView,
  user,
  loginTarget,
  floating,
  headerRef,
  anchorRef,
  onClose,
  onSelect,
}: MobileNavDrawerProps) {
  const { t } = useI18n();
  const [mounted, setMounted] = useState(false);
  const [topOffset, setTopOffset] = useState(floating ? 102 : 80);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const panelAnimRef = useRef<Animation | null>(null);
  const overlayAnimRef = useRef<Animation | null>(null);
  const isOpenRef = useRef(open);
  const hasInitializedRef = useRef(false);
  const onCloseRef = useRef(onClose);

  onCloseRef.current = onClose;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Measure the bottom edge of the header card so the panel docks cleanly below it
  const syncTopOffset = () => {
    const target = anchorRef.current ?? headerRef.current;
    if (!target) return;
    const rect = target.getBoundingClientRect();
    if (rect.bottom > 0) {
      setTopOffset(Math.round(rect.bottom + (floating ? 8 : 0)));
    }
  };

  useLayoutEffect(() => {
    if (!mounted) return;
    if (open) {
      syncTopOffset();
    }
  }, [mounted, open, floating]);

  useEffect(() => {
    if (!mounted || !open) return;
    window.addEventListener('resize', syncTopOffset, { passive: true });
    return () => window.removeEventListener('resize', syncTopOffset);
  }, [mounted, open, floating]);

  // Body scroll lock (with scrollbar-width compensation to prevent horizontal jump) & Escape key handling
  useEffect(() => {
    if (!mounted || !open) return;

    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mounted, open]);

  // Automatically close if viewport crosses into desktop breakpoint
  useEffect(() => {
    if (!mounted || !open) return;
    const mq = window.matchMedia?.('(min-width: 1024px)');
    if (!mq) return;
    const handleChange = (e: MediaQueryListEvent) => {
      if (e.matches) onCloseRef.current(false);
    };
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, [mounted, open]);

  // Drive interruptible right-side slide & backdrop fade using Web Animations API
  useEffect(() => {
    if (!mounted) return;
    const rootEl = rootRef.current;
    const panelEl = panelRef.current;
    const overlayEl = overlayRef.current;
    if (!rootEl || !panelEl || !overlayEl) return;

    isOpenRef.current = open;
    const closedTransform = floating ? 'translate3d(calc(100% + 24px), 0, 0)' : 'translate3d(100%, 0, 0)';
    const openTransform = 'translate3d(0, 0, 0)';

    const setInert = (inert: boolean) => {
      if (inert) {
        panelEl.setAttribute('inert', '');
      } else {
        panelEl.removeAttribute('inert');
      }
    };

    const applySettledState = (nextOpen: boolean) => {
      panelEl.style.transform = nextOpen ? openTransform : closedTransform;
      overlayEl.style.opacity = nextOpen ? '1' : '0';
      rootEl.style.visibility = nextOpen ? 'visible' : 'hidden';
      rootEl.style.pointerEvents = nextOpen ? 'auto' : 'none';
      overlayEl.style.pointerEvents = nextOpen ? 'auto' : 'none';
      panelEl.style.pointerEvents = nextOpen ? 'auto' : 'none';
      setInert(!nextOpen);
    };

    // Initial mount stays hidden without running an animation
    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      applySettledState(open);
      return;
    }

    // Respect prefers-reduced-motion with instant switching
    if (prefersReducedMotion() || typeof panelEl.animate !== 'function') {
      panelAnimRef.current?.cancel();
      overlayAnimRef.current?.cancel();
      panelAnimRef.current = null;
      overlayAnimRef.current = null;
      applySettledState(open);
      return;
    }

    rootEl.style.visibility = 'visible';
    rootEl.style.pointerEvents = open ? 'auto' : 'none';
    overlayEl.style.pointerEvents = open ? 'auto' : 'none';
    panelEl.style.pointerEvents = open ? 'auto' : 'none';
    setInert(!open);

    const activePanelAnim = panelAnimRef.current;
    const activeOverlayAnim = overlayAnimRef.current;

    // Mid-flight interruption: reverse the EXACT same running animation from its current position
    if (activePanelAnim && activePanelAnim.playState === 'running') {
      const movingForward = activePanelAnim.playbackRate >= 0;
      if ((open && !movingForward) || (!open && movingForward)) {
        activePanelAnim.reverse();
      }
      if (activeOverlayAnim && activeOverlayAnim.playState === 'running') {
        const overlayForward = activeOverlayAnim.playbackRate >= 0;
        if ((open && !overlayForward) || (!open && overlayForward)) {
          activeOverlayAnim.reverse();
        }
      }
      return;
    }

    // Cancel any finished animation before creating a clean open/close travel animation
    activePanelAnim?.cancel();
    activeOverlayAnim?.cancel();

    const panelKeyframes = open
      ? [{ transform: closedTransform }, { transform: openTransform }]
      : [{ transform: openTransform }, { transform: closedTransform }];

    const overlayKeyframes = open
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ opacity: 1 }, { opacity: 0 }];

    const panelAnim = panelEl.animate(panelKeyframes, {
      duration: SLIDE_DURATION_MS,
      easing: SLIDE_EASING,
      fill: 'forwards',
    });

    const overlayAnim = overlayEl.animate(overlayKeyframes, {
      duration: SLIDE_DURATION_MS,
      easing: 'ease-out',
      fill: 'forwards',
    });

    panelAnimRef.current = panelAnim;
    overlayAnimRef.current = overlayAnim;

    const handleFinish = () => {
      if (panelAnimRef.current !== panelAnim) return;
      const settledOpen = isOpenRef.current;
      panelAnim.cancel();
      overlayAnim.cancel();
      panelAnimRef.current = null;
      overlayAnimRef.current = null;
      applySettledState(settledOpen);
    };

    panelAnim.addEventListener('finish', handleFinish, { once: true });
  }, [mounted, open, floating]);

  // Cleanup animations on unmount
  useEffect(() => {
    return () => {
      panelAnimRef.current?.cancel();
      overlayAnimRef.current?.cancel();
      panelAnimRef.current = null;
      overlayAnimRef.current = null;
    };
  }, []);

  if (!mounted || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      ref={rootRef}
      className="fixed inset-0 z-[70] lg:hidden"
      style={{ visibility: 'hidden', pointerEvents: 'none' }}
    >
      {/* Subtle backdrop overlay — closes drawer on tap/click */}
      <div
        ref={overlayRef}
        aria-hidden="true"
        onClick={() => onClose(true)}
        className="absolute inset-0 bg-[#040B1A]/48 dark:bg-[#020612]/68 backdrop-blur-[2px]"
        style={{ opacity: 0 }}
      />

      {/* Right-side sliding navigation panel (icons exclusively inside mobile panel) */}
      <aside
        ref={panelRef}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label={t('nav.mobileNavAria')}
        className={`fixed right-0 flex flex-col w-[min(312px,84vw)] overflow-hidden bg-white/98 dark:bg-[#111C2E]/98 backdrop-blur-xl border border-slate-200/90 dark:border-[#2B3B52] shadow-[0_24px_56px_rgba(4,11,26,0.28)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.62)] ${
          floating ? 'mr-3 sm:mr-6 rounded-2xl' : 'border-r-0 border-b-0 rounded-bl-2xl'
        }`}
        style={{
          top: `${topOffset}px`,
          maxHeight: floating
            ? `calc(100dvh - ${topOffset + 16}px)`
            : `calc(100dvh - ${topOffset}px)`,
          height: floating ? 'auto' : `calc(100dvh - ${topOffset}px)`,
          transform: floating ? 'translate3d(calc(100% + 24px), 0, 0)' : 'translate3d(100%, 0, 0)',
          willChange: 'transform',
        }}
      >
        <nav aria-label={t('nav.mobileNavAria')} className="flex-1 overflow-y-auto overscroll-contain p-3.5 space-y-1">
          <p className="px-3 pb-1.5 pt-0.5 text-[11px] font-semibold uppercase tracking-[0.09em] text-[#64748B] dark:text-slate-400">
            {t('nav.navigateLabel')}
          </p>

          {PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelect(item.id)}
                className={`group relative flex items-center gap-3 w-full text-start px-3 py-2.5 min-h-[46px] rounded-xl text-[14.5px] transition-colors duration-150 cursor-pointer active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#55D6E8] ${
                  active
                    ? 'bg-[#EAF3FF] dark:bg-[#1677F2]/20 text-[#0A2558] dark:text-white font-semibold'
                    : 'text-[#334155] dark:text-slate-200 font-medium hover:bg-slate-100/90 dark:hover:bg-white/[0.06]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute start-0 top-2.5 bottom-2.5 w-[3px] rounded-e-full bg-[#1677F2] dark:bg-[#60A5FA]"
                  />
                )}
                <span
                  className={`flex items-center justify-center w-8 h-8 rounded-lg shrink-0 transition-colors ${
                    active
                      ? 'bg-[#1677F2] text-white shadow-[0_4px_12px_rgba(22,119,242,0.28)]'
                      : 'bg-slate-100 dark:bg-[#1C2D45] text-[#475569] dark:text-slate-300 group-hover:text-[#0A2558] dark:group-hover:text-white'
                  }`}
                >
                  <Icon className="w-[17px] h-[17px]" strokeWidth={2.05} />
                </span>
                <span className="flex-1 truncate">{t(item.labelKey)}</span>
                <ChevronRight
                  className={`w-4 h-4 shrink-0 transition-transform duration-150 rtl:rotate-180 ${
                    active
                      ? 'text-[#1677F2] dark:text-[#60A5FA] translate-x-0'
                      : 'text-slate-300 dark:text-slate-600 group-hover:text-slate-500 dark:group-hover:text-slate-300 group-hover:translate-x-0.5'
                  }`}
                />
              </button>
            );
          })}

          <div className="pt-2.5 mt-2 border-t border-slate-200/75 dark:border-[#2B3B52] space-y-2">
            <LanguageSelector variant="drawer" onAfterSelect={() => onClose(false)} />

            <button
              type="button"
              aria-current={currentView === 'emergency' ? 'page' : undefined}
              onClick={() => onSelect('emergency')}
              className={`group relative flex items-center gap-3 w-full text-start px-3 py-2.5 min-h-[48px] rounded-xl text-[14.5px] font-semibold border transition-colors duration-150 cursor-pointer active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#DC2626] ${
                currentView === 'emergency'
                  ? 'bg-red-50 dark:bg-red-950/55 text-[#B91C1C] dark:text-[#FCA5A5] border-red-300 dark:border-red-700/70'
                  : 'bg-red-50/70 dark:bg-red-950/30 text-[#DC2626] dark:text-[#F87171] border-red-200/80 dark:border-red-900/55 hover:bg-red-50 dark:hover:bg-red-950/50'
              }`}
            >
              <span className="flex items-center justify-center w-8 h-8 rounded-lg shrink-0 bg-[#DC2626] text-white shadow-[0_4px_12px_rgba(220,38,38,0.28)]">
                <Siren className="w-[17px] h-[17px]" strokeWidth={2.15} />
              </span>
              <span className="flex-1 truncate">{t('nav.emergency')}</span>
              <ChevronRight className="w-4 h-4 shrink-0 text-[#DC2626]/65 dark:text-[#F87171]/70 group-hover:translate-x-0.5 transition-transform duration-150 rtl:rotate-180" />
            </button>
          </div>
        </nav>

        <div className="p-3.5 pt-2.5 border-t border-slate-200/80 dark:border-[#2B3B52] bg-slate-50/75 dark:bg-[#0D1727]/85">
          <button
            type="button"
            aria-current={currentView === 'login' ? 'page' : undefined}
            onClick={() => onSelect(loginTarget)}
            className={`w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] text-[14px] font-semibold text-white rounded-full shadow-[0_8px_20px_rgba(10,37,88,0.24)] transition-colors duration-150 cursor-pointer active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#55D6E8] ${
              currentView === 'login'
                ? 'bg-[#1677F2] hover:bg-[#1E88FF]'
                : 'bg-[#0A2558] hover:bg-[#0D3275] dark:bg-[#1677F2] dark:hover:bg-[#2585FF]'
            }`}
          >
            {user ? (
              <UserCheck className="w-[17px] h-[17px] shrink-0" strokeWidth={2.1} />
            ) : (
              <LogIn className="w-[17px] h-[17px] shrink-0" strokeWidth={2.1} />
            )}
            <span>{user ? (user.role === 'Patient' ? t('nav.patientPortal') : t('nav.staffPortal')) : t('nav.login')}</span>
          </button>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
