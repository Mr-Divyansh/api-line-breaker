import { useEffect, useState } from 'react';
import { Bell, BellOff, Check, Loader2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  disableBrowserPushSubscription,
  enableBrowserPushSubscription,
  getBrowserPushPermission,
  type BrowserPushPermission,
} from '../lib/pushClient';
import type { NotificationPreferences } from '../types';

export function NotificationPreferencesPanel() {
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [permission, setPermission] = useState<BrowserPushPermission>(() =>
    getBrowserPushPermission(),
  );
  const [pushConfigured, setPushConfigured] = useState<boolean>(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ configured: boolean; public_key: string | null }>('/push/public-key')
      .then((res) => {
        if (active) setPushConfigured(Boolean(res?.configured));
      })
      .catch(() => {
        if (active) setPushConfigured(false);
      });

    apiRequest<NotificationPreferences>('/notifications/preferences')
      .then((res) => {
        if (active) setPrefs(res);
      })
      .catch(() => {
        // In Demo Mode without server cookie, default local preference toggles gracefully
        if (active) {
          setPrefs({
            user_id: 'demo-local',
            user_role: 'Patient',
            enabled: true,
            queue_updates: true,
            messages: true,
            appointments: true,
            reassignments: true,
            browser_push_enabled: false,
          });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const updatePref = async (patch: Partial<NotificationPreferences>) => {
    if (!prefs) return;
    const next = { ...prefs, ...patch };
    setPrefs(next);
    setStatusMsg(null);
    try {
      const saved = await apiRequest<NotificationPreferences>('/notifications/preferences', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setPrefs(saved);
    } catch {
      // Keep UI responsive in local Demo Mode while being honest
      setStatusMsg('Saved for this session. Connect to a live server account to persist across devices.');
    }
  };

  const handleTogglePush = async () => {
    if (!prefs || busy) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      if (prefs.browser_push_enabled) {
        const res = await disableBrowserPushSubscription();
        await updatePref({ browser_push_enabled: false });
        setStatusMsg(res.message);
      } else {
        const res = await enableBrowserPushSubscription();
        setPermission(res.permission);
        if (res.ok) {
          await updatePref({ browser_push_enabled: true });
        }
        setStatusMsg(res.message);
      }
    } finally {
      setBusy(false);
    }
  };

  if (!prefs) return null;

  return (
    <div className="rounded-2xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-[#123B66] dark:text-[#F3F6FC] flex items-center gap-2">
          {prefs.enabled ? (
            <Bell className="w-4 h-4 text-[#1769E0]" />
          ) : (
            <BellOff className="w-4 h-4 text-slate-400" />
          )}
          Notification Preferences
        </h3>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-[#0E192A] text-[#64748B] dark:text-[#9FB0C7]">
          Push: {pushConfigured ? permission : 'In-app only'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        {(
          [
            ['queue_updates', 'Queue Updates'],
            ['messages', 'Staff Messages'],
            ['appointments', 'Appointments'],
            ['reassignments', 'Doctor Changes'],
          ] as const
        ).map(([key, label]) => (
          <label
            key={key}
            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-[#24344C] px-2.5 py-2 cursor-pointer"
          >
            <span className="text-[#334155] dark:text-[#E2E8F0]">{label}</span>
            <input
              type="checkbox"
              checked={Boolean(prefs[key])}
              onChange={(e) => void updatePref({ [key]: e.target.checked })}
              className="accent-[#1769E0] w-3.5 h-3.5"
            />
          </label>
        ))}
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={() => void handleTogglePush()}
        className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[#1769E0]/30 bg-[#EAF3FF]/60 dark:bg-[#1769E0]/15 text-xs font-semibold text-[#123B66] dark:text-[#BFDBFE] hover:bg-[#EAF3FF] dark:hover:bg-[#1769E0]/25 disabled:opacity-50 cursor-pointer"
      >
        {busy ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : prefs.browser_push_enabled ? (
          <Check className="w-3.5 h-3.5" />
        ) : (
          <Bell className="w-3.5 h-3.5" />
        )}
        {prefs.browser_push_enabled
          ? 'Disable Browser Push Alerts'
          : pushConfigured
            ? 'Enable Browser Push Alerts'
            : 'Check Browser Push Availability'}
      </button>

      {statusMsg && (
        <p className="text-[11px] text-[#64748B] dark:text-[#9FB0C7] leading-relaxed">{statusMsg}</p>
      )}
    </div>
  );
}
