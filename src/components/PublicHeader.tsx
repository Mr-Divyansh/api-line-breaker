import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { AppView } from '../lib/format';
import type { AuthUser } from '../types';

interface PublicHeaderProps {
  currentView: AppView;
  user: AuthUser | null;
  onNavigate: (view: AppView, anchor?: string) => void;
}

export function PublicHeader({ currentView, user, onNavigate }: PublicHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const staffTarget: AppView = user
    ? user.role === 'Admin'
      ? 'admin'
      : user.role === 'Doctor'
        ? 'doctor'
        : 'reception'
    : 'login';

  const handleLink = (view: AppView, anchor?: string) => {
    setMobileOpen(false);
    onNavigate(view, anchor);
  };

  const navLinkClass = (active: boolean) =>
    `hover:text-[#123B66] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
      active ? 'text-[#1769E0] font-semibold underline underline-offset-8 decoration-2 decoration-[#1769E0]' : ''
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => handleLink('home')}
          className="whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1769E0]"
        >
          <BrandLogo size="md" />
        </button>

        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#64748B]"
        >
          <button
            type="button"
            onClick={() => handleLink('find-place')}
            className={navLinkClass(currentView === 'find-place')}
          >
            Find a Place
          </button>
          <button
            type="button"
            onClick={() => handleLink('track')}
            className={navLinkClass(currentView === 'track')}
          >
            Track Token
          </button>
          <button
            type="button"
            onClick={() => handleLink('display')}
            className={navLinkClass(currentView === 'display')}
          >
            Display
          </button>
          <button
            type="button"
            onClick={() => handleLink('emergency')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              currentView === 'emergency'
                ? 'text-[#DC4545] font-semibold underline underline-offset-8 decoration-2 decoration-[#DC4545]'
                : 'text-[#DC4545]/90 hover:text-[#DC4545]'
            }`}
          >
            Emergency
          </button>
          <button
            type="button"
            onClick={() => handleLink(staffTarget)}
            className={navLinkClass(currentView === 'login')}
          >
            {user ? 'Dashboard' : 'Staff Login'}
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleLink('register')}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1769E0]"
          >
            Get Your Token
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden p-2 rounded-lg text-[#123B66] hover:bg-[#EAF3FF] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1">
          <button type="button" onClick={() => handleLink('home')} className="block w-full text-left py-2.5 text-sm font-medium text-[#172B4D]">
            Home
          </button>
          <button type="button" onClick={() => handleLink('find-place')} className="block w-full text-left py-2.5 text-sm font-medium text-[#172B4D]">
            Find a Place
          </button>
          <button type="button" onClick={() => handleLink('track')} className="block w-full text-left py-2.5 text-sm font-medium text-[#172B4D]">
            Track Token
          </button>
          <button type="button" onClick={() => handleLink('display')} className="block w-full text-left py-2.5 text-sm font-medium text-[#172B4D]">
            Display Screen
          </button>
          <button type="button" onClick={() => handleLink('emergency')} className="block w-full text-left py-2.5 text-sm font-semibold text-[#DC4545]">
            Emergency Help (112)
          </button>
          <button type="button" onClick={() => handleLink(staffTarget)} className="block w-full text-left py-2.5 text-sm font-medium text-[#172B4D]">
            {user ? 'Staff Dashboard' : 'Staff Login'}
          </button>
          <div className="pt-3">
            <button
              type="button"
              onClick={() => handleLink('register')}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#1769E0] rounded-lg"
            >
              Get Your Token
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
