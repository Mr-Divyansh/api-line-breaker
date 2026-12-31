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
import { ThemeToggle } from './ThemeToggle';
import { LanguageSelector } from './LanguageSelector';
import { DemoDataResetButton } from './DemoDataResetButton';
import { PwaInstallButton } from './PwaControls';
import { useI18n } from '../i18n/I18nContext';
import type { AuthUser } from '../types';
import type { AppView } from '../lib/format';
import type { ThemeMode } from '../lib/theme';

interface WorkspaceShellProps {
  user: AuthUser;
  currentView: AppView;
  theme: ThemeMode;
  onToggleTheme: (next?: ThemeMode) => void;
  onNavigate: (view: AppView) => void;
  onLogout: () => void;
  onResetDemoData?: () => Promise<void> | void;
  children: ReactNode;
}

export function WorkspaceShell({
  user,
  currentView,
  theme,
  onToggleTheme,
  onNavigate,
  onLogout,
  onResetDemoData,
  children,
}: WorkspaceShellProps) {
  const { t } = useI18n();
  const navItems: { view: AppView; label: string; icon: typeof ClipboardList; visible: boolean }[] = [
    {
      view: 'reception',
      label: t('nav.receptionDesk'),
      icon: ClipboardList,
      visible: user.role === 'Receptionist' || user.role === 'Admin',
    },
    {
      view: 'doctor',
      label: t('nav.doctorQueue'),
      icon: Stethoscope,
      visible: user.role === 'Doctor' || user.role === 'Admin',
    },
    {
      view: 'admin',
      label: t('nav.adminAnalytics'),
      icon: BarChart3,
      visible: user.role === 'Admin',
    },
    {
      view: 'find-place',
      label: t('nav.findPlace'),
      icon: MapPin,
      visible: true,
    },
    {
      view: 'display',
      label: t('nav.displayScreen'),
      icon: Monitor,
      visible: true,
    },
    {
      view: 'home',
      label: t('nav.publicSite'),
      icon: Globe,
      visible: true,
    },
  ];

  return (
    <div className="alb-workspace-shell min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B1220]">
      <a href="#main-content" className="alb-skip-link">
        {t('nav.skipToContent')}
      </a>
      {/* Left Sidebar (Desktop) — pinned to the viewport so nav links & logout stay visible while scrolling */}
      <aside className="hidden lg:flex sticky top-0 h-dvh self-start w-64 shrink-0 bg-[#123B66] dark:bg-[#0E192A] dark:border-r dark:border-[#2B3B52] text-white flex-col overflow-hidden">
        <div className="shrink-0 h-16 px-6 flex items-center border-b border-white/10">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            aria-label="API Line Breaker Home"
            className="cursor-pointer rounded-md"
          >
            <BrandLogo size="sm" inverted />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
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
                    aria-current={active ? 'page' : undefined}
                    onClick={() => onNavigate(item.view)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1769E0] text-white'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Icon aria-hidden="true" className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
          </nav>
        </div>

        <div className="shrink-0 p-4 border-t border-white/10 space-y-2.5 bg-[#123B66] dark:bg-[#0E192A]">
          <div className="px-2">
            <p className="text-sm font-semibold text-white truncate">{user.name}</p>
            <p className="text-xs text-white/65 truncate">
              {user.access_role || user.role}
              {user.department_name ? ` · ${user.department_name}` : ''}
            </p>
          </div>
          {onResetDemoData && (
            <DemoDataResetButton onReset={onResetDemoData} variant="sidebar" />
          )}
          <PwaInstallButton variant="sidebar" />
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-semibold text-white bg-white/12 hover:bg-[#DC4545] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{currentView === 'admin' ? t('nav.leaveAdminPanel') : t('nav.leaveStaffPortal')}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 min-h-16 bg-white dark:bg-[#111C2E] border-b border-slate-200 dark:border-[#2B3B52] px-3 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <span className="lg:hidden font-display text-sm font-extrabold text-[#123B66] dark:text-[#F3F6FC] whitespace-nowrap">
              <span className="sm:hidden">ALB Staff</span>
              <span className="hidden sm:inline">API Line Breaker</span>
            </span>
            <span className="text-sm text-[#64748B] dark:text-[#8B9BB2] truncate hidden sm:inline">
              {t('nav.staffPortal')} / <strong className="text-[#123B66] dark:text-[#F3F6FC] font-semibold capitalize">{currentView}</strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto min-w-0 max-w-full">
            <nav aria-label={t('nav.workspaceNavAria')} className="lg:hidden flex items-center gap-1">
              {navItems
                .filter((i) => i.visible && ['reception', 'doctor', 'admin'].includes(i.view))
                .map((i) => (
                  <button
                    key={i.view}
                    type="button"
                    aria-label={i.label}
                    aria-current={currentView === i.view ? 'page' : undefined}
                    onClick={() => onNavigate(i.view)}
                    className={`min-h-[36px] px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                      currentView === i.view
                        ? 'bg-[#EAF3FF] dark:bg-[#183B68] text-[#1769E0] dark:text-[#6EA8FF]'
                        : 'text-[#475569] dark:text-[#B7C4D8]'
                    }`}
                  >
                    {i.label.split(' ')[0]}
                  </button>
                ))}
            </nav>
            <LanguageSelector variant="compact" />
            <ThemeToggle theme={theme} onToggleTheme={onToggleTheme} size="compact" />
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold text-[#123B66] dark:text-[#F3F6FC] bg-slate-100 dark:bg-[#1B2B45] hover:bg-red-50 hover:text-[#DC4545] dark:hover:bg-red-950/50 dark:hover:text-[#FCA5A5] border border-slate-200 dark:border-[#2B3B52] rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <LogOut aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {currentView === 'admin' ? t('nav.leaveAdminPanel') : t('nav.leavePortal')}
              </span>
              <span className="sm:hidden">{t('common.exit')}</span>
            </button>
            <span className="hidden xl:inline text-xs font-medium text-[#475569] dark:text-[#B7C4D8] whitespace-nowrap">
              {user.name} · {user.access_role || user.role}
            </span>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 focus:outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}
