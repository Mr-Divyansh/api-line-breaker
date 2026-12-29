import type {
  StoredAppointment,
  StoredAppointmentReminder,
} from './store.ts';

export type AutoReminderWindow = '24h' | '2h' | '30m';

const WINDOW_THRESHOLDS: Array<{ key: AutoReminderWindow; maxMs: number; minMs: number }> = [
  { key: '30m', maxMs: 30 * 60_000, minMs: 0 },
  { key: '2h', maxMs: 2 * 60 * 60_000, minMs: 30 * 60_000 },
  { key: '24h', maxMs: 24 * 60 * 60_000, minMs: 2 * 60 * 60_000 },
];

export interface DueReminderCandidate {
  appointment: StoredAppointment;
  window: AutoReminderWindow;
}

/**
 * Pure, duplicate-safe selector for upcoming Scheduled appointments that owe a
 * reminder in the 24h, 2h, or 30m window.
 */
export function selectDueAppointmentReminders(
  appointments: StoredAppointment[],
  existingReminders: StoredAppointmentReminder[],
  nowMs = Date.now(),
): DueReminderCandidate[] {
  const sentKeys = new Set(
    existingReminders.map((r) => `${r.appointment_id}::${r.reminder_window}`),
  );
  const due: DueReminderCandidate[] = [];

  for (const appt of appointments) {
    if (appt.status !== 'Scheduled') continue;
    const scheduledMs = new Date(appt.scheduled_at).getTime();
    if (!Number.isFinite(scheduledMs)) continue;
    const deltaMs = scheduledMs - nowMs;
    if (deltaMs <= 0 || deltaMs > 24 * 60 * 60_000) continue;

    for (const win of WINDOW_THRESHOLDS) {
      if (deltaMs <= win.maxMs && deltaMs > win.minMs) {
        const key = `${appt.id}::${win.key}`;
        if (!sentKeys.has(key)) {
          due.push({ appointment: appt, window: win.key });
        }
        break;
      }
    }
  }

  return due;
}
