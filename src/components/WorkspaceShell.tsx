import { ReactNode } from 'react';
import {
  BarChart3,
  ClipboardList,
  Globe,
  LogOut,
  MapPin,
  Monitor,
  Stethoscope,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { AuthUser } from '../types';
import type { AppView } from '../lib/format';

interface WorkspaceShellProps {
  user: AuthUser;
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  onLogout: () => void;
  children: ReactNode;
}

export function WorkspaceShell({
  user,
  currentView,
  onNavigate,
  onLogout,
  children,
}: WorkspaceShellProps) {
  const navItems: { view: AppView; label: string; icon: typeof ClipboardList; visible: boolean }[] = [
    {
      view: 'reception',
      label: 'Reception Desk',
      icon: ClipboardList,
      visible: user.role === 'Receptionist' || user.role === 'Admin',
    },
    {
      view: 'doctor',
      label: 'Doctor Queue',
      icon: Stethoscope,
      visible: user.role === 'Doctor' || user.role === 'Admin',
    },
    {
      view: 'admin',
      label: 'Admin & Analytics',
      icon: BarChart3,
      visible: user.role === 'Admin',
    },
    {
      view: 'find-place',
      label: 'Find a Place',
      icon: MapPin,
      visible: true,
    },
    {
      view: 'display',
      label: 'Display Screen',
      icon: Monitor,
      visible: true,
    },
    {
      view: 'home',
      label: 'Public Site',
      icon: Globe,
      visible: true,
    },
  ];

  return (
    <div className="min-h-screen flex bg-[#F8FAFC]">
      {/* Left Sidebar (Desktop) */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-[#123B66] text-white flex-col justify-between">
        <div>
          <div className="h-16 px-6 flex items-center border-b border-white/10">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="cursor-pointer"
            >
              <BrandLogo size="sm" inverted />
            </button>
          </div>
          <nav aria-label="Workspace navigation" className="p-4 space-y-1">
            {navItems
              .filter((item) => item.visible)
              .map((item) => {
                const Icon = item.icon;
                const active = currentView === item.view;
                return (
                  <button
                    key={item.view}
                    type="button"
                    onClick={() => onNavigate(item.view)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1769E0] text-white'
                        : 'text-white/75 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10">
          <div className="px-2 mb-3">
            <p className="text-sm font-semibold text-white truncate">{user.name}</p>
            <p className="text-xs text-white/65 truncate">
              {user.role}
              {user.department_name ? ` · ${user.department_name}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-sm font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="min-h-16 bg-white border-b border-slate-200 px-3 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <span className="lg:hidden font-display text-sm font-extrabold text-[#123B66] whitespace-nowrap">
              <span className="sm:hidden">ALB Staff</span>
              <span className="hidden sm:inline">API Line Breaker</span>
            </span>
            <span className="text-sm text-[#64748B] truncate hidden sm:inline">
              Staff Portal / <strong className="text-[#123B66] font-semibold capitalize">{currentView}</strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto max-w-full">
            <div className="lg:hidden flex items-center gap-1">
              {navItems
                .filter((i) => i.visible && ['reception', 'doctor', 'admin'].includes(i.view))
                .map((i) => (
                  <button
                    key={i.view}
                    type="button"
                    onClick={() => onNavigate(i.view)}
                    className={`min-h-[36px] px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                      currentView === i.view
                        ? 'bg-[#EAF3FF] text-[#1769E0]'
                        : 'text-[#64748B]'
                    }`}
                  >
                    {i.label.split(' ')[0]}
                  </button>
                ))}
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="lg:hidden min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-[#64748B] border border-slate-300 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
            <span className="hidden lg:inline text-xs font-medium text-[#64748B] whitespace-nowrap">
              {user.name} · {user.role}
            </span>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
