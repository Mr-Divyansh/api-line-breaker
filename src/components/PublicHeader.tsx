import { useState } from 'react';
import { Menu, Siren, User, UserRound, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { AppView } from '../lib/format';
import type { AuthUser } from '../types';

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
        ? 'text-[#0B63F6]'
        : 'text-[#0E2A5C]/85 hover:text-[#0B63F6]'
    }`;

  return (
    <header
      className={
        floating
          ? 'fixed top-3 sm:top-4 left-0 right-0 z-40 px-3 sm:px-6 lg:px-8 pointer-events-none'
          : 'sticky top-0 z-40 bg-[#F8FAFC]/90 backdrop-blur-md px-3 sm:px-6 lg:px-8 py-3 border-b border-slate-200/70'
      }
    >
      <div className="max-w-7xl mx-auto pointer-events-auto">
        <div className="bg-white/90 backdrop-blur-xl border border-white/80 rounded-2xl shadow-[0_10px_32px_rgba(11,52,120,0.14)] px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Left: Brand Logo */}
          <button
            type="button"
            onClick={() => handleLink('home')}
            className="whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B63F6] rounded-lg"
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
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2.5px] rounded-full bg-[#0B63F6]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleLink('find-place')}
              className={navLinkClass(currentView === 'find-place')}
            >
              Find Place
              {currentView === 'find-place' && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2.5px] rounded-full bg-[#0B63F6]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleLink('track')}
              className={navLinkClass(currentView === 'track')}
            >
              Track Token
              {currentView === 'track' && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2.5px] rounded-full bg-[#0B63F6]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleLink('emergency')}
              className={`relative py-1.5 inline-flex items-center gap-1.5 text-[14px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentView === 'emergency'
                  ? 'text-[#DC2626]'
                  : 'text-[#EF4444] hover:text-[#DC2626]'
              }`}
            >
              <Siren className="w-4 h-4 shrink-0" strokeWidth={2.2} />
              Emergency
              {currentView === 'emergency' && (
                <span className="absolute left-0 right-0 -bottom-0.5 h-[2.5px] rounded-full bg-[#EF4444]" />
              )}
            </button>
          </nav>

          {/* Right: Staff & Patient Actions Only (No Admin) */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleLink(staffTarget)}
              className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-[#0B63F6] bg-white/90 border border-[#0B63F6]/45 rounded-xl hover:bg-[#EAF3FF] hover:border-[#0B63F6] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B63F6]"
            >
              <User className="w-4 h-4 shrink-0" strokeWidth={2} />
              {user ? 'Staff Portal' : 'Login as Staff'}
            </button>

            <button
              type="button"
              onClick={() => handleLink('track')}
              className="inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-white bg-gradient-to-r from-[#0B63F6] to-[#1778F2] rounded-xl shadow-[0_6px_18px_rgba(11,99,246,0.3)] hover:from-[#0852CE] hover:to-[#0B63F6] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B63F6]"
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
            className="lg:hidden p-2 rounded-xl text-[#0E2A5C] hover:bg-[#EAF3FF] transition-colors cursor-pointer shrink-0"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="lg:hidden mt-2 bg-white/95 backdrop-blur-xl border border-white/80 rounded-2xl shadow-[0_14px_34px_rgba(11,52,120,0.18)] p-4 space-y-1">
            <button
              type="button"
              onClick={() => handleLink('home')}
              className={`block w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                currentView === 'home' ? 'bg-[#EAF3FF] text-[#0B63F6]' : 'text-[#0E2A5C] hover:bg-slate-50'
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleLink('find-place')}
              className={`block w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                currentView === 'find-place' ? 'bg-[#EAF3FF] text-[#0B63F6]' : 'text-[#0E2A5C] hover:bg-slate-50'
              }`}
            >
              Find Place
            </button>
            <button
              type="button"
              onClick={() => handleLink('track')}
              className={`block w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                currentView === 'track' ? 'bg-[#EAF3FF] text-[#0B63F6]' : 'text-[#0E2A5C] hover:bg-slate-50'
              }`}
            >
              Track Token
            </button>
            <button
              type="button"
              onClick={() => handleLink('emergency')}
              className="flex items-center gap-2 w-full text-left px-3 py-2.5 rounded-xl text-sm font-bold text-[#EF4444] hover:bg-red-50 transition-colors cursor-pointer"
            >
              <Siren className="w-4 h-4" />
              Emergency
            </button>

            <div className="pt-3 mt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleLink(staffTarget)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#0B63F6] bg-white border border-[#0B63F6]/45 rounded-xl hover:bg-[#EAF3FF] cursor-pointer"
              >
                <User className="w-4 h-4" />
                {user ? 'Staff Portal' : 'Login as Staff'}
              </button>
              <button
                type="button"
                onClick={() => handleLink('track')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#0B63F6] to-[#1778F2] rounded-xl cursor-pointer"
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
