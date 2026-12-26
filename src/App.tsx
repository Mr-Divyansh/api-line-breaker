import { useState, useEffect, useCallback } from 'react';
import { apiRequest } from './lib/api';
import { enableSmoothWheelScroll, smoothScrollToElement, smoothScrollToY } from './lib/smoothScroll';
import { getMetaForView, getPathForView, resolveViewFromLocation } from './lib/routing';
import type { AppView } from './lib/format';
import type { AuthUser, Department } from './types';
import { PublicHeader } from './components/PublicHeader';
import { HomeView } from './components/HomeView';
import { RegisterTokenView } from './components/RegisterTokenView';
import { TrackTokenView } from './components/TrackTokenView';
import { FindPlaceView } from './components/FindPlaceView';
import { EmergencyView } from './components/EmergencyView';
import { AboutView } from './components/AboutView';
import { DeveloperProfileView } from './components/DeveloperProfileView';
import { DisplayScreenView } from './components/DisplayScreenView';
import { StaffLoginView } from './components/StaffLoginView';
import { WorkspaceShell } from './components/WorkspaceShell';
import { ReceptionDashboard } from './components/ReceptionDashboard';
import { DoctorDashboard } from './components/DoctorDashboard';
import { AdminDashboard } from './components/AdminDashboard';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [selectedDeptForRegister, setSelectedDeptForRegister] = useState<string | null>(null);
  const [trackingTokenParam, setTrackingTokenParam] = useState<string | null>(null);
  const [routeFromCode, setRouteFromCode] = useState<string | null>('ENT-01');
  const [routeToCode, setRouteToCode] = useState<string | null>('CD-01');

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
      .catch(() => setUser(null));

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
    const smoothViews: AppView[] = ['home', 'about', 'developer', 'emergency', 'register', 'track'];
    if (!smoothViews.includes(view)) return;
    return enableSmoothWheelScroll();
  }, [view]);

  // Keep document title, meta description, and OpenGraph title/description synced per view
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const meta = getMetaForView(view);
    document.title = meta.title;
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

  const syncUrl = (nextView: AppView) => {
    if (typeof window === 'undefined') return;
    const nextPath = getPathForView(nextView);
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
    if (authedUser.role === 'Admin') setView('admin');
    else if (authedUser.role === 'Doctor') setView('doctor');
    else setView('reception');
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setUser(null);
    setView('home');
  };

  if (view === 'display') {
    return (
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
    );
  }

  const isWorkspaceView = view === 'reception' || view === 'doctor' || view === 'admin';
  if (isWorkspaceView && user) {
    return (
      <WorkspaceShell
        user={user}
        currentView={view}
        onNavigate={(v) => navigate(v)}
        onLogout={handleLogout}
      >
        {view === 'reception' && (user.role === 'Receptionist' || user.role === 'Admin') && (
          <ReceptionDashboard
            departments={departments}
            onRefreshDepartments={loadDepartments}
          />
        )}
        {view === 'doctor' && (user.role === 'Doctor' || user.role === 'Admin') && (
          <DoctorDashboard
            user={user}
            departments={departments}
            onRefreshDepartments={loadDepartments}
          />
        )}
        {view === 'admin' && user.role === 'Admin' && (
          <AdminDashboard onRefreshDepartments={loadDepartments} />
        )}
      </WorkspaceShell>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <PublicHeader
        currentView={view}
        user={user}
        onNavigate={navigate}
        floating={view === 'home'}
      />
      <main key={view} className="flex-1 alb-view-enter">
        {view === 'home' && (
          <HomeView
            departments={departments}
            onNavigate={navigate}
            onSelectDeptForRegister={(deptId) => {
              setSelectedDeptForRegister(deptId);
              navigate('register');
            }}
          />
        )}
        {view === 'register' && (
          <RegisterTokenView
            departments={departments}
            initialDepartmentId={selectedDeptForRegister}
            onTrackWithCredential={(cred) => {
              setTrackingTokenParam(cred);
              navigate('track');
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
        {(view === 'login' || (isWorkspaceView && !user)) && (
          <StaffLoginView
            onLoginSuccess={handleLoginSuccess}
            onBackHome={() => navigate('home')}
          />
        )}
      </main>
    </div>
  );
}
