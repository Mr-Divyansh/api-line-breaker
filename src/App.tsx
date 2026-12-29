import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { apiRequest, clearSavedPatientSlips } from './lib/api';
import { enableSmoothWheelScroll, smoothScrollToElement, smoothScrollToY } from './lib/smoothScroll';
import { getMetaForView, getPathForView, resolveViewFromLocation } from './lib/routing';
import {
  canAccessWorkspaceView,
  getDashboardViewForRole,
  getWorkspaceLabel,
} from './lib/authValidation';
import type { AppView } from './lib/format';
import type { AuthUser, Department } from './types';
import {
  applyThemeToDocument,
  getNextTheme,
  persistTheme,
  readStoredTheme,
  type ThemeMode,
} from './lib/theme';
import { PublicHeader } from './components/PublicHeader';
import { BackToTopButton } from './components/BackToTopButton';
import { HomeView } from './components/HomeView';
import { RouteLoadingFallback, ViewErrorBoundary } from './components/ViewErrorBoundary';
import { PwaStatusBanner } from './components/PwaControls';
import { getCurrentDemoUser, resetDemoDatabase } from './lib/localDemoDb';

// Route-level code splitting: HomeView stays eager for fast first paint; all other routes load on demand.
const RegisterTokenView = lazy(() =>
  import('./components/RegisterTokenView').then((m) => ({ default: m.RegisterTokenView })),
);
const TrackTokenView = lazy(() =>
  import('./components/TrackTokenView').then((m) => ({ default: m.TrackTokenView })),
);
const FindPlaceView = lazy(() =>
  import('./components/FindPlaceView').then((m) => ({ default: m.FindPlaceView })),
);
const EmergencyView = lazy(() =>
  import('./components/EmergencyView').then((m) => ({ default: m.EmergencyView })),
);
const AboutView = lazy(() =>
  import('./components/AboutView').then((m) => ({ default: m.AboutView })),
);
const DeveloperProfileView = lazy(() =>
  import('./components/DeveloperProfileView').then((m) => ({ default: m.DeveloperProfileView })),
);
const DisplayScreenView = lazy(() =>
  import('./components/DisplayScreenView').then((m) => ({ default: m.DisplayScreenView })),
);
const StaffLoginView = lazy(() =>
  import('./components/StaffLoginView').then((m) => ({ default: m.StaffLoginView })),
);
const WorkspaceShell = lazy(() =>
  import('./components/WorkspaceShell').then((m) => ({ default: m.WorkspaceShell })),
);
const ReceptionDashboard = lazy(() =>
  import('./components/ReceptionDashboard').then((m) => ({ default: m.ReceptionDashboard })),
);
const DoctorDashboard = lazy(() =>
  import('./components/DoctorDashboard').then((m) => ({ default: m.DoctorDashboard })),
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);
const PatientPortalView = lazy(() =>
  import('./components/PatientPortalView').then((m) => ({ default: m.PatientPortalView })),
);

const SMOOTH_PUBLIC_VIEWS: AppView[] = [
  'home',
  'about',
  'developer',
  'emergency',
  'register',
  'track',
  'login',
];

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [theme, setTheme] = useState<ThemeMode>(() => readStoredTheme());
  const [departments, setDepartments] = useState<Department[]>([]);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [selectedDeptForRegister, setSelectedDeptForRegister] = useState<string | null>(null);
  const [trackingTokenParam, setTrackingTokenParam] = useState<string | null>(null);
  const [routeFromCode, setRouteFromCode] = useState<string | null>('ENT-01');
  const [routeToCode, setRouteToCode] = useState<string | null>('CD-01');
  const [routeAnnouncement, setRouteAnnouncement] = useState('');

  const loadDepartments = useCallback(async () => {
    try {
      const data = await apiRequest<Department[]>('/departments');
      setDepartments(data);
    } catch {
      // ignore transient network error
    }
  }, []);

  useEffect(() => {
    loadDepartments();
    const poll = setInterval(loadDepartments, 8000);

    if (typeof window !== 'undefined') {
      const resolved = resolveViewFromLocation(window.location.pathname, window.location.search);
      if (resolved.trackingToken) setTrackingTokenParam(resolved.trackingToken);
      if (resolved.deptId) setSelectedDeptForRegister(resolved.deptId);
      setView(resolved.view);
    }

    // Check existing HttpOnly staff session cookie (no localStorage token)
    apiRequest<AuthUser>('/auth/me')
      .then((u) => setUser(u))
      .catch(() => setUser(null))
      .finally(() => setAuthLoading(false));

    const onPopState = () => {
      const resolved = resolveViewFromLocation(window.location.pathname, window.location.search);
      if (resolved.trackingToken) setTrackingTokenParam(resolved.trackingToken);
      if (resolved.deptId) setSelectedDeptForRegister(resolved.deptId);
      setView(resolved.view);
    };
    window.addEventListener('popstate', onPopState);

    return () => {
      clearInterval(poll);
      window.removeEventListener('popstate', onPopState);
    };
  }, [loadDepartments]);

  useEffect(() => {
    if (!SMOOTH_PUBLIC_VIEWS.includes(view)) return;
    return enableSmoothWheelScroll();
  }, [view]);

  useEffect(() => {
    applyThemeToDocument(theme);
    persistTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback((next?: ThemeMode) => {
    setTheme((prev) => next ?? getNextTheme(prev));
  }, []);

  // Keep document title, meta description, OpenGraph tags, and screen-reader announcement synced per view
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const meta = getMetaForView(view);
    document.title = meta.title;
    setRouteAnnouncement(meta.title);
    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector<HTMLMetaElement>(selector);
      if (el) el.setAttribute('content', content);
    };
    setMeta('meta[name="description"]', meta.description);
    setMeta('meta[property="og:title"]', meta.title);
    setMeta('meta[property="og:description"]', meta.description);
    setMeta('meta[name="twitter:title"]', meta.title);
    setMeta('meta[name="twitter:description"]', meta.description);
  }, [view]);

  const syncUrl = (nextView: AppView, explicitPath?: string) => {
    if (typeof window === 'undefined') return;
    const nextPath = explicitPath ?? getPathForView(nextView);
    if (window.location.pathname !== nextPath || window.location.search) {
      window.history.pushState({ view: nextView }, '', nextPath);
    }
  };

  const navigate = (nextView: AppView, anchor?: string) => {
    if (nextView === 'home' && anchor) {
      if (view === 'home') {
        smoothScrollToElement(anchor, 88);
      } else {
        setView('home');
        syncUrl('home');
        setTimeout(() => {
          smoothScrollToElement(anchor, 88);
        }, 90);
      }
      return;
    }
    setView(nextView);
    syncUrl(nextView);
    smoothScrollToY(0, 620);
  };

  const openIndoorRoute = (fromCode: string, toCode: string) => {
    setRouteFromCode(fromCode);
    setRouteToCode(toCode);
    navigate('find-place');
  };

  const handleLoginSuccess = (authedUser: AuthUser) => {
    setUser(authedUser);
    const target = getDashboardViewForRole(authedUser.role);
    setView(target);
    syncUrl(target);
    smoothScrollToY(0, 420);
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setUser(null);
    setView('home');
    if (typeof window !== 'undefined') {
      window.history.replaceState({ view: 'home' }, '', '/');
    }
    smoothScrollToY(0, 420);
  };

  const handleResetDemoData = async () => {
    await resetDemoDatabase();
    clearSavedPatientSlips();
    setTrackingTokenParam(null);
    const activeDemoUser = await getCurrentDemoUser();
    if (user && !activeDemoUser) {
      setUser(null);
      setView('login');
      syncUrl('login');
    } else if (activeDemoUser) {
      setUser(activeDemoUser);
    }
    await loadDepartments();
  };

  const liveAnnouncer = (
    <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
      {routeAnnouncement}
    </div>
  );

  if (view === 'display') {
    return (
      <>
        {liveAnnouncer}
        <PwaStatusBanner />
        <ViewErrorBoundary resetKey={view} onResetHome={() => navigate('home')}>
          <Suspense fallback={<RouteLoadingFallback label="Loading live waiting display…" />}>
            <DisplayScreenView
              onExit={() =>
                navigate(
                  user
                    ? user.role === 'Admin'
                      ? 'admin'
                      : user.role === 'Doctor'
                        ? 'doctor'
                        : 'reception'
                    : 'home',
                )
              }
            />
          </Suspense>
        </ViewErrorBoundary>
      </>
    );
  }

  const isWorkspaceView = view === 'reception' || view === 'doctor' || view === 'admin';
  const isProtectedView = isWorkspaceView || view === 'patient';

  // Wait for the initial session check on protected routes to prevent flashing the login form
  if (isProtectedView && authLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-screen flex items-center justify-center bg-[#F4F7FC] dark:bg-[#0B1220] text-[#123B66] dark:text-[#F3F6FC]"
      >
        <div className="flex flex-col items-center gap-3">
          <div
            aria-hidden="true"
            className="w-8 h-8 rounded-full border-2 border-[#123B66]/20 dark:border-white/20 border-t-[#1677F2] dark:border-t-[#55D6E8] animate-spin"
          />
          <p className="text-sm text-[#475569] dark:text-white/75">Checking session…</p>
        </div>
      </div>
    );
  }

  if (isWorkspaceView && user) {
    const allowed = canAccessWorkspaceView(user.role, view);
    const fallbackView = getDashboardViewForRole(user.role);
    return (
      <>
        {liveAnnouncer}
        <PwaStatusBanner />
        <ViewErrorBoundary resetKey={view} onResetHome={() => navigate('home')}>
          <Suspense fallback={<RouteLoadingFallback label="Loading staff workspace…" />}>
            <WorkspaceShell
              user={user}
              currentView={view}
              theme={theme}
              onToggleTheme={toggleTheme}
              onNavigate={(v) => navigate(v)}
              onLogout={handleLogout}
              onResetDemoData={handleResetDemoData}
            >
              {!allowed && (
                <div
                  role="alert"
                  className="max-w-lg mx-auto mt-10 bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-2xl p-6 sm:p-8 text-center space-y-4"
                >
                  <h1 className="font-display text-xl font-bold text-[#123B66] dark:text-[#F3F6FC]">
                    Access Restricted
                  </h1>
                  <p className="text-sm text-[#475569] dark:text-[#B7C4D8]">
                    Your account ({user.role}) does not have permission to view the {getWorkspaceLabel(view)}.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(fallbackView)}
                    className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold text-white bg-[#1769E0] hover:bg-[#123B66] rounded-lg transition-colors cursor-pointer"
                  >
                    Go to {getWorkspaceLabel(fallbackView)}
                  </button>
                </div>
              )}
              {allowed && view === 'reception' && (
                <ReceptionDashboard
                  key={user.id}
                  user={user}
                  departments={departments}
                  onRefreshDepartments={loadDepartments}
                />
              )}
              {allowed && view === 'doctor' && (
                <DoctorDashboard
                  key={user.id}
                  user={user}
                  departments={departments}
                  onRefreshDepartments={loadDepartments}
                />
              )}
              {allowed && view === 'admin' && (
                <AdminDashboard
                  key={user.id}
                  theme={theme}
                  onRefreshDepartments={loadDepartments}
                  onResetDemoData={handleResetDemoData}
                />
              )}
            </WorkspaceShell>
          </Suspense>
        </ViewErrorBoundary>
      </>
    );
  }

  const showScrollUtilities = SMOOTH_PUBLIC_VIEWS.includes(view);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1220]">
      {liveAnnouncer}
      <PwaStatusBanner />
      <a href="#main-content" className="alb-skip-link">
        Skip to main content
      </a>
      <PublicHeader
        currentView={view}
        user={user}
        theme={theme}
        onToggleTheme={toggleTheme}
        onNavigate={navigate}
        floating={view === 'home'}
      />
      <main id="main-content" tabIndex={-1} key={view} className="flex-1 alb-view-enter focus:outline-none">
        {view === 'home' ? (
          <HomeView
            departments={departments}
            onNavigate={navigate}
            onSelectDeptForRegister={(deptId) => {
              setSelectedDeptForRegister(deptId);
              navigate('register');
            }}
          />
        ) : (
          <ViewErrorBoundary resetKey={view} onResetHome={() => navigate('home')}>
            <Suspense fallback={<RouteLoadingFallback />}>
              {view === 'register' && (
                <RegisterTokenView
                  user={user}
                  departments={departments}
                  initialDepartmentId={selectedDeptForRegister}
                  onTrackWithCredential={(cred) => {
                    setTrackingTokenParam(cred);
                    setView('track');
                    syncUrl('track', `/track/${encodeURIComponent(cred)}`);
                    smoothScrollToY(0, 620);
                  }}
                  onNavigateToLocation={(locCode) => openIndoorRoute('ENT-01', locCode)}
                  onOpenEmergency={() => navigate('emergency')}
                  onBackHome={() => navigate('home')}
                  onRefreshDepartments={loadDepartments}
                />
              )}
              {view === 'track' && (
                <TrackTokenView
                  initialTrackingToken={trackingTokenParam}
                  onNavigateToLocation={(locCode) => openIndoorRoute('ENT-01', locCode)}
                  onGoRegister={() => {
                    setSelectedDeptForRegister(null);
                    navigate('register');
                  }}
                  onNavigate={navigate}
                />
              )}
              {view === 'find-place' && (
                <FindPlaceView
                  initialFromCode={routeFromCode}
                  initialToCode={routeToCode}
                  onNavigate={navigate}
                />
              )}
              {view === 'emergency' && (
                <EmergencyView onOpenRoute={openIndoorRoute} onNavigate={navigate} />
              )}
              {view === 'about' && <AboutView onNavigate={navigate} />}
              {view === 'developer' && <DeveloperProfileView onNavigate={navigate} />}
              {view === 'patient' && user && user.role === 'Patient' && (
                <PatientPortalView
                  key={user.id}
                  user={user}
                  onLogout={handleLogout}
                  onResetDemoData={handleResetDemoData}
                  onNavigateToLocation={(locCode) => openIndoorRoute('ENT-01', locCode)}
                  onGoRegister={() => {
                    setSelectedDeptForRegister(null);
                    navigate('register');
                  }}
                />
              )}
              {view === 'patient' && user && user.role !== 'Patient' && (
                <div className="max-w-lg mx-auto mt-16 px-4">
                  <div className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-2xl p-6 sm:p-8 text-center space-y-4">
                    <h1 className="font-display text-xl font-bold text-[#123B66] dark:text-[#F3F6FC]">
                      Signed in as {user.role}
                    </h1>
                    <p className="text-sm text-[#475569] dark:text-[#B7C4D8]">
                      You are currently signed in to a staff session ({user.email}). Open your {getWorkspaceLabel(getDashboardViewForRole(user.role))} or sign out to enter the Patient Portal.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => navigate(getDashboardViewForRole(user.role))}
                        className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1769E0] hover:bg-[#123B66] rounded-lg cursor-pointer"
                      >
                        Open {getWorkspaceLabel(getDashboardViewForRole(user.role))}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleLogout()}
                        className="px-5 py-2.5 text-sm font-semibold text-[#123B66] dark:text-[#F3F6FC] bg-slate-100 dark:bg-[#1B2B45] rounded-lg cursor-pointer"
                      >
                        Sign Out
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {(view === 'login' || (isProtectedView && !user)) && (
                <StaffLoginView
                  user={user}
                  departments={departments}
                  onSelectDeptForRegister={(deptId) => {
                    setSelectedDeptForRegister(deptId);
                    navigate('register');
                  }}
                  redirectReason={
                    isProtectedView && !user
                      ? `Please sign in to open the ${getWorkspaceLabel(view)}.`
                      : null
                  }
                  onLoginSuccess={(authedUser) => {
                    if (isProtectedView && canAccessWorkspaceView(authedUser.role, view)) {
                      setUser(authedUser);
                      setView(view);
                      syncUrl(view);
                      smoothScrollToY(0, 420);
                      return;
                    }
                    handleLoginSuccess(authedUser);
                  }}
                  onLogout={handleLogout}
                  onNavigate={(nextView) => navigate(nextView)}
                  onBackHome={() => navigate('home')}
                />
              )}
            </Suspense>
          </ViewErrorBoundary>
        )}
      </main>
      {showScrollUtilities && <BackToTopButton />}
    </div>
  );
}
