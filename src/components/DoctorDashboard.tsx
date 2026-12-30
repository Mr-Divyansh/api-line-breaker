import { useState, useEffect, useCallback, useRef } from 'react';
import { sortTokensSmartPriority } from '../lib/queueIntelligence';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flag,
  Info,
  Loader2,
  MessageCircle,
  Pause,
  PhoneCall,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  SkipForward,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import {
  apiRequest,
  ApiError,
  getStoragePersistenceLabel,
  isLocalDemoModeActive,
  resolveRuntimeStorageKind,
  type RuntimeStorageKind,
} from '../lib/api';
import { formatCountdown, formatTime, statusTextClass } from '../lib/format';
import { useQueueRealtime } from '../lib/realtime';
import type {
  AuthUser,
  AvailabilityStatus,
  Department,
  QueueMessage,
  QueueSettings,
  QueueToken,
  TokenStatus,
} from '../types';

interface DoctorQueueData {
  department: Department | null;
  grace_settings: QueueSettings;
  in_consultation: QueueToken[];
  called: QueueToken[];
  waiting: QueueToken[];
  completed: QueueToken[];
}

interface DoctorDashboardProps {
  user: AuthUser;
  departments: Department[];
  onRefreshDepartments: () => void;
}

const AVAILABILITY_OPTIONS: AvailabilityStatus[] = ['Available', 'In Clinic', 'On Break', 'Off Duty'];
const FINISHED_STATUSES = new Set<TokenStatus>(['Completed', 'Skipped', 'Cancelled', 'No Show']);
const EMERGENCY_REASON_PRESETS = [
  'Acute chest discomfort',
  'Severe respiratory distress',
  'Uncontrolled bleeding / trauma',
  'High fever / pediatric distress',
  'Sudden neurological symptoms',
];

function sortWaitingLocal(list: QueueToken[]): QueueToken[] {
  return sortTokensSmartPriority(list);
}

function reconcileTokenIntoQueue(prev: DoctorQueueData | null, updated: QueueToken): DoctorQueueData | null {
  if (!prev) return prev;
  // Ignore updates belonging to a different department when viewing a scoped department
  if (prev.department && updated.department_id !== prev.department.id) {
    return prev;
  }

  const remove = (arr: QueueToken[]) => arr.filter((t) => t.id !== updated.id);
  let in_consultation = remove(prev.in_consultation);
  let called = remove(prev.called);
  let waiting = remove(prev.waiting);
  let completed = remove(prev.completed);

  if (updated.queue_status === 'In Consultation') {
    in_consultation = [updated, ...in_consultation].sort(
      (a, b) =>
        new Date(b.consultation_started_at ?? b.called_at ?? b.issued_at).getTime() -
        new Date(a.consultation_started_at ?? a.called_at ?? a.issued_at).getTime(),
    );
  } else if (updated.queue_status === 'Called') {
    called = [...called, updated].sort(
      (a, b) => new Date(a.called_at ?? a.issued_at).getTime() - new Date(b.called_at ?? b.issued_at).getTime(),
    );
  } else if (updated.queue_status === 'Waiting') {
    waiting = sortWaitingLocal([...waiting, updated]);
  } else if (FINISHED_STATUSES.has(updated.queue_status)) {
    completed = [updated, ...completed].sort(
      (a, b) => new Date(b.completed_at ?? b.issued_at).getTime() - new Date(a.completed_at ?? a.issued_at).getTime(),
    );
  }

  return {
    ...prev,
    in_consultation,
    called,
    waiting,
    completed,
  };
}

export function DoctorDashboard({
  user,
  departments,
  onRefreshDepartments,
}: DoctorDashboardProps) {
  const [selectedDeptId, setSelectedDeptId] = useState<string>(
    user.role === 'Doctor' ? user.department_id || 'dept-gm' : departments[0]?.id || 'dept-gm',
  );
  const [queueData, setQueueData] = useState<DoctorQueueData | null>(null);
  const [availability, setAvailability] = useState<AvailabilityStatus>(
    user.availability_status || 'In Clinic',
  );
  const [savingAvail, setSavingAvail] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [togglingArrivals, setTogglingArrivals] = useState(false);
  const [addingBatch, setAddingBatch] = useState(false);
  const [demoBatchSize, setDemoBatchSize] = useState(3);
  const [selectedWaitingIds, setSelectedWaitingIds] = useState<string[]>([]);
  const [batchActionBusy, setBatchActionBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [arrivalNotice, setArrivalNotice] = useState<{ text: string; isDemo: boolean } | null>(null);
  const [storageKind, setStorageKind] = useState<RuntimeStorageKind>('unknown');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Sequence guard prevents older polling/SSE responses from overwriting newer mutation state
  const requestSeqRef = useRef(0);
  const activeMsgTokenRef = useRef<string | null>(null);
  const arrivalTimerRef = useRef<number | null>(null);
  const addBatchLockRef = useRef(false);

  // Modals
  const [emergencyModalToken, setEmergencyModalToken] = useState<QueueToken | null>(null);
  const [emergencyNote, setEmergencyNote] = useState('');
  const [extendToken, setExtendToken] = useState<QueueToken | null>(null);
  const [extendMins, setExtendMins] = useState('5');
  const [extendReason, setExtendReason] = useState('Patient confirmed on the way');
  const [extendError, setExtendError] = useState<string | null>(null);
  const [cancelToken, setCancelToken] = useState<QueueToken | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);

  // Messaging Modal
  const [msgToken, setMsgToken] = useState<QueueToken | null>(null);
  const [messages, setMessages] = useState<QueueMessage[]>([]);
  const [msgLoading, setMsgLoading] = useState(false);
  const [msgSending, setMsgSending] = useState(false);
  const [msgError, setMsgError] = useState<string | null>(null);
  const [msgSuccess, setMsgSuccess] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  activeMsgTokenRef.current = msgToken?.id ?? null;

  const activeDeptScope = user.role === 'Doctor' ? user.department_id : selectedDeptId;

  const loadQueue = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      const qs =
        user.role === 'Admin' && selectedDeptId
          ? `?department_id=${encodeURIComponent(selectedDeptId)}`
          : '';
      const data = await apiRequest<DoctorQueueData>(`/staff/queues${qs}`);
      if (seq !== requestSeqRef.current) return;
      setQueueData(data);
      setSelectedWaitingIds((prev) => {
        const waitingSet = new Set(data.waiting.map((t) => t.id));
        const next = prev.filter((id) => waitingSet.has(id));
        return next.length === prev.length ? prev : next;
      });
      if (typeof data.grace_settings?.demo_batch_size === 'number') {
        setDemoBatchSize(data.grace_settings.demo_batch_size);
      }
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to load queue.',
      });
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [user.role, selectedDeptId]);

  const applyAuthoritativeToken = useCallback((updated: QueueToken) => {
    // Bump request sequence so any already-in-flight poll cannot revert this newer state
    requestSeqRef.current += 1;
    setQueueData((prev) => reconcileTokenIntoQueue(prev, updated));
  }, []);

  const refreshOpenMessages = useCallback(async (tokenId: string) => {
    try {
      const rows = await apiRequest<QueueMessage[]>(
        `/queues/tokens/${encodeURIComponent(tokenId)}/messages`,
      );
      if (activeMsgTokenRef.current === tokenId) {
        setMessages(rows);
        setMsgError(null);
      }
    } catch (err) {
      if (activeMsgTokenRef.current === tokenId) {
        setMsgError(err instanceof ApiError ? err.message : 'Unable to load message history.');
      }
    }
  }, []);

  const { connected: liveConnected } = useQueueRealtime({
    enabled: true,
    departmentId: activeDeptScope ?? null,
    onEvent: (event) => {
      void loadQueue();
      onRefreshDepartments();
      if (event.type === 'token:created' && event.token_number) {
        const isDemoEvent = event.is_demo === true || event.reason === 'demo_arrival';
        setArrivalNotice({
          isDemo: isDemoEvent,
          text: isDemoEvent
            ? `Demo patient arrived: token ${event.token_number} added to waiting queue.`
            : `New patient arrived: token ${event.token_number} added to waiting queue.`,
        });
        if (arrivalTimerRef.current !== null) {
          window.clearTimeout(arrivalTimerRef.current);
        }
        arrivalTimerRef.current = window.setTimeout(() => {
          setArrivalNotice(null);
          arrivalTimerRef.current = null;
        }, 6500);
      }
      if (
        (event.type === 'message:sent' ||
          event.type === 'message:read' ||
          event.type === 'queue:updated') &&
        activeMsgTokenRef.current &&
        event.entity_id === activeMsgTokenRef.current
      ) {
        void refreshOpenMessages(activeMsgTokenRef.current);
        if (event.type === 'message:sent') {
          void apiRequest(
            `/queues/tokens/${encodeURIComponent(activeMsgTokenRef.current)}/messages/read`,
            { method: 'POST' },
          ).catch(() => undefined);
        }
      }
    },
  });

  useEffect(() => {
    let active = true;
    const detectStorage = async () => {
      const [localBridge, health] = await Promise.all([
        isLocalDemoModeActive().catch(() => false),
        apiRequest<{ storage?: { mode?: string } }>('/health').catch(() => null),
      ]);
      if (!active) return;
      setStorageKind(
        resolveRuntimeStorageKind({
          serverStorageMode: health?.storage?.mode ?? null,
          localDemoBridgeActive: localBridge,
        }),
      );
    };
    void detectStorage();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    loadQueue();
    const id = setInterval(loadQueue, liveConnected ? 15000 : 4000);
    const clock = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearInterval(id);
      clearInterval(clock);
      if (arrivalTimerRef.current !== null) {
        window.clearTimeout(arrivalTimerRef.current);
      }
    };
  }, [loadQueue, liveConnected]);

  const handleAvailabilityChange = async (next: AvailabilityStatus) => {
    setSavingAvail(true);
    setNotice(null);
    try {
      await apiRequest('/staff/me/availability', {
        method: 'PATCH',
        body: JSON.stringify({ availability_status: next }),
      });
      setAvailability(next);
      setNotice({ type: 'ok', text: `Your availability is now set to ${next}.` });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Could not update availability.',
      });
    } finally {
      setSavingAvail(false);
    }
  };

  const openMessages = async (token: QueueToken) => {
    setMsgToken(token);
    setMessages([]);
    setReplyText('');
    setMsgError(null);
    setMsgSuccess(null);
    setMsgLoading(true);
    try {
      const rows = await apiRequest<QueueMessage[]>(
        `/queues/tokens/${encodeURIComponent(token.id)}/messages`,
      );
      setMessages(rows);
      void apiRequest(
        `/queues/tokens/${encodeURIComponent(token.id)}/messages/read`,
        { method: 'POST' },
      ).catch(() => undefined);
      setQueueData((prev) => {
        if (!prev) return prev;
        const clearUnread = (arr: QueueToken[]) =>
          arr.map((t) =>
            t.id === token.id ? { ...t, unread_for_doctor_count: 0, message_count: rows.length } : t,
          );
        return {
          ...prev,
          in_consultation: clearUnread(prev.in_consultation),
          called: clearUnread(prev.called),
          waiting: clearUnread(prev.waiting),
          completed: clearUnread(prev.completed),
        };
      });
    } catch (err) {
      setMsgError(err instanceof ApiError ? err.message : 'Could not load messages for this token.');
    } finally {
      setMsgLoading(false);
    }
  };

  const handleSendReply = async (text: string, existingClientId?: string) => {
    const trimmed = text.trim();
    if (!msgToken || !trimmed || msgSending) return;
    const clientMessageId =
      existingClientId ||
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setMsgSending(true);
    setMsgError(null);
    setMsgSuccess(null);
    try {
      const saved = await apiRequest<QueueMessage>(
        `/queues/tokens/${encodeURIComponent(msgToken.id)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ body: trimmed, client_message_id: clientMessageId }),
        },
      );
      setReplyText('');
      setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
      setMsgSuccess('Reply saved in the shared patient conversation.');
      // Increment message_count and update latest message metadata immediately
      setQueueData((prev) => {
        if (!prev) return prev;
        const bump = (arr: QueueToken[]) =>
          arr.map((t) =>
            t.id === msgToken.id
              ? {
                  ...t,
                  message_count: (t.message_count ?? 0) + 1,
                  unread_for_doctor_count: 0,
                  latest_message_sender_role: saved.sender_role,
                  latest_message_preview: saved.body,
                  latest_message_at: saved.created_at,
                }
              : t,
          );
        return {
          ...prev,
          in_consultation: bump(prev.in_consultation),
          called: bump(prev.called),
          waiting: bump(prev.waiting),
          completed: bump(prev.completed),
        };
      });
    } catch (err) {
      setMsgError(err instanceof ApiError ? err.message : 'Failed to save message.');
    } finally {
      setMsgSending(false);
    }
  };

  const handleSetGracePreset = async (seconds: number) => {
    try {
      await apiRequest('/settings/queue', {
        method: 'PATCH',
        body: JSON.stringify({ grace_period_seconds: seconds }),
      });
      setNotice({
        type: 'ok',
        text: `Grace period updated to ${seconds === 60 ? '1 min (Demo)' : `${seconds / 60} min (Standard)`}.`,
      });
      void loadQueue();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Could not update timer.',
      });
    }
  };

  const handleToggleDemoArrivals = async (intervalOverride?: number) => {
    if (togglingArrivals || !queueData?.grace_settings?.demo_mode) return;
    setTogglingArrivals(true);
    try {
      const current = queueData.grace_settings.auto_demo_arrivals_enabled !== false;
      const nextEnabled = intervalOverride !== undefined ? current : !current;
      const res = await apiRequest<{
        demo_mode: boolean;
        auto_demo_arrivals_enabled: boolean;
        demo_arrival_interval_seconds: number;
        demo_max_waiting_per_dept?: number;
        demo_max_total_tokens?: number;
        demo_batch_size?: number;
      }>('/demo/arrivals/toggle', {
        method: 'POST',
        body: JSON.stringify({
          enabled: nextEnabled,
          ...(intervalOverride !== undefined ? { demo_arrival_interval_seconds: intervalOverride } : {}),
        }),
      });
      setQueueData((prev) =>
        prev
          ? {
              ...prev,
              grace_settings: {
                ...prev.grace_settings,
                auto_demo_arrivals_enabled: res.auto_demo_arrivals_enabled,
                demo_arrival_interval_seconds: res.demo_arrival_interval_seconds,
                demo_max_waiting_per_dept: res.demo_max_waiting_per_dept ?? prev.grace_settings.demo_max_waiting_per_dept,
                demo_max_total_tokens: res.demo_max_total_tokens ?? prev.grace_settings.demo_max_total_tokens,
                demo_batch_size: res.demo_batch_size ?? prev.grace_settings.demo_batch_size,
              },
            }
          : prev,
      );
      setNotice({
        type: 'ok',
        text:
          intervalOverride !== undefined
            ? `Demo arrival interval updated to every ${res.demo_arrival_interval_seconds}s.`
            : res.auto_demo_arrivals_enabled
              ? `Demo patient arrivals resumed (every ${res.demo_arrival_interval_seconds}s).`
              : 'Automatic demo patient arrivals paused.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Could not update demo arrivals.',
      });
    } finally {
      setTogglingArrivals(false);
    }
  };

  const handleAddMoreDemoQueue = async () => {
    if (addBatchLockRef.current || addingBatch) return;
    const deptId = queueData?.department?.id || activeDeptScope || undefined;
    const idempotencyKey =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `batch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    addBatchLockRef.current = true;
    setAddingBatch(true);
    setNotice(null);
    try {
      const res = await apiRequest<{
        added_count: number;
        requested_count: number;
        tokens: QueueToken[];
        partial_reason?: string | null;
        deduplicated?: boolean;
      }>('/demo/arrivals/add-batch', {
        method: 'POST',
        body: JSON.stringify({
          count: demoBatchSize,
          department_id: deptId,
          idempotency_key: idempotencyKey,
        }),
      });
      await loadQueue();
      onRefreshDepartments();
      const nums = res.tokens.map((t) => t.token_number).join(', ');
      setNotice({
        type: 'ok',
        text: res.partial_reason
          ? `Added ${res.added_count} of ${res.requested_count} demo patient(s): ${nums}. (${res.partial_reason})`
          : `Added ${res.added_count} demo patient(s) to queue: ${nums}.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Could not add demo patients to queue.',
      });
    } finally {
      addBatchLockRef.current = false;
      setAddingBatch(false);
    }
  };

  const toggleSelectWaiting = (tokenId: string) => {
    setSelectedWaitingIds((prev) =>
      prev.includes(tokenId) ? prev.filter((id) => id !== tokenId) : [...prev, tokenId],
    );
  };

  const handleBatchStatus = async (status: 'Called' | 'Skipped') => {
    if (batchActionBusy || selectedWaitingIds.length === 0) return;
    setBatchActionBusy(true);
    setNotice(null);
    const targets = waitingTokens.filter((t) => selectedWaitingIds.includes(t.id));
    let updatedCount = 0;
    let firstError: string | null = null;
    for (const token of targets) {
      try {
        const updated = await apiRequest<QueueToken>(
          `/queues/tokens/${encodeURIComponent(token.id)}/status`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              queue_status: status,
              note: `Batch marked ${status} by ${user.name}`,
            }),
          },
        );
        applyAuthoritativeToken(updated);
        updatedCount += 1;
      } catch (err) {
        if (!firstError) {
          firstError = err instanceof ApiError ? err.message : `Could not update ${token.token_number}.`;
        }
      }
    }
    setSelectedWaitingIds([]);
    await loadQueue();
    onRefreshDepartments();
    setBatchActionBusy(false);
    if (updatedCount > 0 && !firstError) {
      setNotice({ type: 'ok', text: `Moved ${updatedCount} selected patient(s) to ${status}.` });
    } else if (updatedCount > 0 && firstError) {
      setNotice({ type: 'err', text: `Updated ${updatedCount} patient(s), with error: ${firstError}` });
    } else if (firstError) {
      setNotice({ type: 'err', text: firstError });
    }
  };

  const handleCallNext = async () => {
    const deptId = queueData?.department?.id || selectedDeptId;
    if (!deptId || busyId !== null) return;
    setNotice(null);
    setBusyId('call-next');
    setBusyAction('call-next');
    try {
      const called = await apiRequest<QueueToken>(
        `/queues/departments/${encodeURIComponent(deptId)}/call-next`,
        { method: 'POST' },
      );
      applyAuthoritativeToken(called);
      setNotice({
        type: 'ok',
        text: `Called token ${called.token_number} (${called.patient_name || called.patient_reference}). Grace countdown started.`,
      });
      void loadQueue();
      onRefreshDepartments();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to call next patient.',
      });
    } finally {
      setBusyId(null);
      setBusyAction(null);
    }
  };

  const updateStatus = async (token: QueueToken, status: TokenStatus, note?: string) => {
    if (busyId === token.id) return false;
    setNotice(null);
    setBusyId(token.id);
    setBusyAction(status);
    try {
      const updated = await apiRequest<QueueToken>(
        `/queues/tokens/${encodeURIComponent(token.id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ queue_status: status, note }),
        },
      );
      applyAuthoritativeToken(updated);
      setNotice({
        type: 'ok',
        text: `Token ${updated.token_number} (${updated.patient_name || updated.patient_reference}) marked ${updated.queue_status}.`,
      });
      void loadQueue();
      onRefreshDepartments();
      return true;
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Status update failed.',
      });
      // Re-sync with authoritative server state on conflict (e.g. 409)
      void loadQueue();
      return false;
    } finally {
      setBusyId(null);
      setBusyAction(null);
    }
  };

  const openCancelDialog = (token: QueueToken) => {
    setCancelToken(token);
    setCancelReason('');
    setCancelError(null);
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelToken || busyId === cancelToken.id) return;
    setCancelError(null);
    setBusyId(cancelToken.id);
    setBusyAction('Cancelled');
    try {
      const note = cancelReason.trim() || `Cancelled by ${user.role}`;
      const updated = await apiRequest<QueueToken>(
        `/queues/tokens/${encodeURIComponent(cancelToken.id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ queue_status: 'Cancelled', note }),
        },
      );
      applyAuthoritativeToken(updated);
      setNotice({
        type: 'ok',
        text: `Token ${updated.token_number} (${updated.patient_name || updated.patient_reference}) cancelled.`,
      });
      setCancelToken(null);
      setCancelReason('');
      void loadQueue();
      onRefreshDepartments();
    } catch (err) {
      setCancelError(err instanceof ApiError ? err.message : 'Unable to cancel queue entry.');
      void loadQueue();
    } finally {
      setBusyId(null);
      setBusyAction(null);
    }
  };

  const handleRequeue = async (token: QueueToken) => {
    if (busyId === token.id) return;
    setNotice(null);
    setBusyId(token.id);
    setBusyAction('requeue');
    try {
      const updated = await apiRequest<QueueToken>(
        `/queues/tokens/${encodeURIComponent(token.id)}/requeue`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: `Re-queued from ${token.queue_status} by ${user.name}` }),
        },
      );
      applyAuthoritativeToken(updated);
      setNotice({
        type: 'ok',
        text: `Token ${updated.token_number} returned to the Waiting queue${updated.queue_position ? ` at position #${updated.queue_position}` : ''}.`,
      });
      void loadQueue();
      onRefreshDepartments();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Could not re-queue token.',
      });
      void loadQueue();
    } finally {
      setBusyId(null);
      setBusyAction(null);
    }
  };

  const openExtendDialog = (token: QueueToken, defaultReason: string) => {
    setExtendToken(token);
    setExtendMins('5');
    setExtendReason(defaultReason);
    setExtendError(null);
  };

  const handleConfirmExtend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extendToken || busyId === extendToken.id) return;
    const mins = Number(extendMins);
    if (!Number.isInteger(mins) || mins < 1 || mins > 30) {
      setExtendError('Enter a whole number between 1 and 30 minutes.');
      return;
    }
    if (extendReason.trim().length < 2) {
      setExtendError('Provide a brief reason for extending the waiting allowance.');
      return;
    }
    setExtendError(null);
    setBusyId(extendToken.id);
    setBusyAction('extend');
    try {
      const updated = await apiRequest<QueueToken>(
        `/queues/tokens/${encodeURIComponent(extendToken.id)}/extend`,
        {
          method: 'POST',
          body: JSON.stringify({
            minutes: mins,
            reason: extendReason.trim(),
          }),
        },
      );
      applyAuthoritativeToken(updated);
      setNotice({
        type: 'ok',
        text: `Extended waiting allowance for ${updated.token_number} by +${mins} min (total +${updated.extension_minutes} min).`,
      });
      setExtendToken(null);
      void loadQueue();
      onRefreshDepartments();
    } catch (err) {
      setExtendError(err instanceof ApiError ? err.message : 'Could not extend waiting allowance.');
      void loadQueue();
    } finally {
      setBusyId(null);
      setBusyAction(null);
    }
  };

  const handleConfirmEmergency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emergencyModalToken || busyId === emergencyModalToken.id) return;
    setBusyId(emergencyModalToken.id);
    setBusyAction('priority');
    try {
      const trimmedNote = emergencyNote.trim();
      const updated = await apiRequest<QueueToken>(
        `/queues/tokens/${encodeURIComponent(emergencyModalToken.id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            priority: 'Emergency',
            ...(trimmedNote ? { priority_note: trimmedNote } : {}),
          }),
        },
      );
      applyAuthoritativeToken(updated);
      setNotice({
        type: 'ok',
        text: `Token ${updated.token_number} escalated to Emergency priority and audit logged.`,
      });
      setEmergencyModalToken(null);
      setEmergencyNote('');
      void loadQueue();
      onRefreshDepartments();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to escalate token.',
      });
    } finally {
      setBusyId(null);
      setBusyAction(null);
    }
  };

  const inConsultTokens = queueData?.in_consultation ?? [];
  const hasActiveConsult = inConsultTokens.length > 0;
  const calledTokens = queueData?.called ?? [];
  const waitingTokens = queueData?.waiting ?? [];
  const completedTokens = queueData?.completed ?? [];
  const graceSec = queueData?.grace_settings?.grace_period_seconds ?? 300;
  const roomLabel = queueData?.department?.floor_room || 'the consultation room';

  const messagePresets = msgToken
    ? [
        {
          label: 'Consultation ready',
          text: `Your consultation is ready. Please proceed to ${roomLabel}.`,
        },
        {
          label: 'In queue',
          text: `Your token ${msgToken.token_number} is currently in the queue.`,
        },
        {
          label: 'Return to waiting area',
          text: 'Please return to the waiting area.',
        },
        {
          label: 'Completed',
          text: 'Your consultation has been completed. Thank you for visiting.',
        },
      ]
    : [];

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#123B66] dark:text-[#F3F6FC]">
            {queueData?.department?.name || 'Department'} Consultation Queue
          </h1>
          <p className="text-sm text-[#64748B] dark:text-[#9FB0C7] mt-1">
            {queueData?.department?.floor_room}
            {user.role === 'Doctor' && ' · Assigned department access only'}
            {' · '}
            <span className={liveConnected ? 'text-[#16A36A] dark:text-[#4ADE80]' : 'text-[#64748B] dark:text-[#9FB0C7]'}>
              {liveConnected ? 'Real-time updates connected' : 'Auto-refresh polling active'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <label htmlFor="doc-avail" className="text-xs font-medium text-[#64748B] dark:text-[#9FB0C7]">
              Status
            </label>
            <select
              id="doc-avail"
              value={availability}
              disabled={savingAvail}
              onChange={(e) => handleAvailabilityChange(e.target.value as AvailabilityStatus)}
              className="px-3 py-2 text-xs font-semibold bg-white dark:bg-[#131F33] border border-slate-300 dark:border-[#2B3B52] rounded-lg text-[#123B66] dark:text-[#F3F6FC]"
            >
              {AVAILABILITY_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          {user.role === 'Admin' && (
            <select
              aria-label="Select department queue"
              value={selectedDeptId}
              onChange={(e) => {
                setLoading(true);
                setSelectedDeptId(e.target.value);
              }}
              className="px-3 py-2 text-sm bg-white dark:bg-[#131F33] border border-slate-300 dark:border-[#2B3B52] rounded-lg text-[#123B66] dark:text-[#F3F6FC]"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void loadQueue()}
            title="Refresh queue now"
            className="inline-flex h-9 items-center gap-1.5 px-3 text-xs font-semibold text-[#123B66] dark:text-[#F3F6FC] bg-white dark:bg-[#131F33] border border-slate-300 dark:border-[#2B3B52] rounded-lg hover:bg-slate-50 dark:hover:bg-[#1B2B45] active:scale-[0.97] transition-all cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          {queueData?.grace_settings?.demo_mode && (
            <button
              type="button"
              disabled={addingBatch || busyId !== null}
              onClick={() => void handleAddMoreDemoQueue()}
              title="Add a batch of simulated demo patients to the queue"
              className="inline-flex h-9 items-center gap-1.5 px-3.5 text-xs font-semibold text-amber-900 dark:text-amber-100 bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/70 rounded-lg hover:bg-amber-200 dark:hover:bg-amber-900/60 active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
            >
              {addingBatch ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <UserPlus className="w-3.5 h-3.5" />
              )}
              + Add More Patient Queue
            </button>
          )}
          <button
            type="button"
            disabled={busyId !== null || waitingTokens.length === 0}
            onClick={handleCallNext}
            title="Call the next waiting patient"
            className="inline-flex h-9 items-center gap-2 px-5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] active:scale-[0.97] disabled:opacity-50 shadow-[0_2px_10px_rgba(23,105,224,0.28)] transition-all cursor-pointer"
          >
            {busyId === 'call-next' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <PhoneCall className="w-4 h-4" />
            )}
            Call Next Patient
          </button>
        </div>
      </div>

      {/* Grace Period Info & Demo Mode Arrival Controls */}
      <div className="bg-[#EAF3FF]/60 dark:bg-[#13294B]/60 border border-[#1769E0]/20 dark:border-[#38BDF8]/25 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-[#123B66] dark:text-[#E2EEFF]">
          <Clock className="w-4 h-4 text-[#1769E0] dark:text-[#60A5FA]" />
          <span>
            <strong>No-Show Grace Period:</strong>{' '}
            {graceSec === 60
              ? '1 min (Demo)'
              : graceSec < 60
                ? `${graceSec}s (custom)`
                : `${Math.round((graceSec / 60) * 10) / 10} min (Standard)`}
            {' · '}
            <span className="text-[#64748B] dark:text-[#9FB0C7]">
              Auto-advance: {queueData?.grace_settings?.auto_advance_enabled ? 'On' : 'Off'}
            </span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {queueData?.grace_settings?.demo_mode && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={togglingArrivals}
                onClick={() => void handleToggleDemoArrivals()}
                title={
                  queueData.grace_settings.auto_demo_arrivals_enabled !== false
                    ? 'Pause automatic demo patient arrivals'
                    : 'Resume automatic demo patient arrivals'
                }
                className={`inline-flex h-7 items-center gap-1.5 px-2.5 rounded-md font-semibold border transition-all active:scale-[0.97] disabled:opacity-60 cursor-pointer ${
                  queueData.grace_settings.auto_demo_arrivals_enabled !== false
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border-amber-300/80 dark:border-amber-700/60 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                    : 'bg-white dark:bg-[#131F33] text-[#475569] dark:text-[#CBD5E1] border-slate-300 dark:border-[#2B3B52] hover:bg-slate-50 dark:hover:bg-[#1B2B45]'
                }`}
              >
                {togglingArrivals ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : queueData.grace_settings.auto_demo_arrivals_enabled !== false ? (
                  <Pause className="w-3 h-3" />
                ) : (
                  <Play className="w-3 h-3" />
                )}
                <span>
                  Demo Arrivals:{' '}
                  {queueData.grace_settings.auto_demo_arrivals_enabled !== false ? 'Running' : 'Paused'}
                </span>
              </button>
              <label className="inline-flex items-center gap-1 text-[11px] text-[#64748B] dark:text-[#9FB0C7]">
                <span>Interval</span>
                <select
                  aria-label="Demo arrival interval"
                  disabled={togglingArrivals}
                  value={queueData.grace_settings.demo_arrival_interval_seconds ?? 45}
                  onChange={(e) => void handleToggleDemoArrivals(Number(e.target.value))}
                  className="h-7 px-1.5 rounded-md border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#131F33] text-[#123B66] dark:text-[#F3F6FC] font-semibold"
                >
                  <option value={15}>15s</option>
                  <option value={30}>30s</option>
                  <option value={45}>45s</option>
                  <option value={60}>60s</option>
                  <option value={120}>120s</option>
                </select>
              </label>
              <label className="inline-flex items-center gap-1 text-[11px] text-[#64748B] dark:text-[#9FB0C7]">
                <span>Batch</span>
                <select
                  aria-label="Demo queue batch size"
                  disabled={addingBatch}
                  value={demoBatchSize}
                  onChange={(e) => setDemoBatchSize(Number(e.target.value))}
                  className="h-7 px-1.5 rounded-md border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#131F33] text-[#123B66] dark:text-[#F3F6FC] font-semibold"
                >
                  {[1, 2, 3, 5, 8, 10].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {user.role === 'Admin' ? (
            <div className="flex items-center gap-1.5">
              {[
                { sec: 60, label: '1 min (Demo)' },
                { sec: 300, label: '5 min (Standard)' },
              ].map((preset) => (
                <button
                  key={preset.sec}
                  type="button"
                  onClick={() => handleSetGracePreset(preset.sec)}
                  className={`h-7 px-2.5 rounded-md font-semibold transition-all active:scale-[0.97] cursor-pointer ${
                    graceSec === preset.sec
                      ? 'bg-[#1769E0] text-white'
                      : 'bg-white dark:bg-[#131F33] text-[#123B66] dark:text-[#E2EEFF] border border-slate-300 dark:border-[#2B3B52] hover:bg-slate-50 dark:hover:bg-[#1B2B45]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-[11px] text-[#64748B] dark:text-[#9FB0C7]">
              Grace duration configured by Admin
            </span>
          )}
        </div>
      </div>

      {arrivalNotice && (
        <div
          role="status"
          aria-live="polite"
          className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between gap-3 ${
            arrivalNotice.isDemo
              ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50/90 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200'
              : 'border-[#1769E0]/25 dark:border-[#38BDF8]/30 bg-[#EAF3FF] dark:bg-[#13294B]/70 text-[#123B66] dark:text-[#BAE6FD]'
          }`}
        >
          <span className="flex items-center gap-2">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>{arrivalNotice.text}</span>
          </span>
          <button
            type="button"
            aria-label="Dismiss arrival notice"
            onClick={() => setArrivalNotice(null)}
            className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className={`p-4 rounded-lg border text-sm font-medium flex items-center justify-between gap-3 ${
            notice.type === 'ok'
              ? 'border-[#16A36A]/30 bg-[#16A36A]/10 text-[#0F6E47] dark:text-[#6EE7B7]'
              : 'border-[#DC4545]/30 bg-[#DC4545]/5 dark:bg-red-950/35 text-[#DC4545] dark:text-[#FCA5A5]'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            {notice.text}
          </span>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => setNotice(null)}
            className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Patient Messages Inbox Strip — surfaces unread & recent patient messages for this department */}
      {(() => {
        const allDeptTokens = [
          ...inConsultTokens,
          ...calledTokens,
          ...(queueData?.waiting ?? []),
          ...(queueData?.completed ?? []),
        ];
        const tokensWithMsgs = allDeptTokens
          .filter((t) => (t.message_count ?? 0) > 0)
          .sort((a, b) => {
            const uDiff = (b.unread_for_doctor_count ?? 0) - (a.unread_for_doctor_count ?? 0);
            if (uDiff !== 0) return uDiff;
            return (
              new Date(b.latest_message_at ?? b.issued_at).getTime() -
              new Date(a.latest_message_at ?? a.issued_at).getTime()
            );
          });
        if (tokensWithMsgs.length === 0) return null;
        const unreadTotal = tokensWithMsgs.reduce(
          (sum, t) => sum + (t.unread_for_doctor_count ?? 0),
          0,
        );
        return (
          <div className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-[#1769E0]" />
                <h2 className="font-display text-sm font-bold text-[#123B66] dark:text-[#F3F6FC]">
                  Patient Messages ({tokensWithMsgs.length})
                </h2>
                {unreadTotal > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#16A36A] text-white">
                    {unreadTotal} unread
                  </span>
                )}
              </div>
              <span className="text-[11px] text-[#64748B] dark:text-[#9FB0C7]">
                Scoped to {queueData?.department?.name || 'your department'}
              </span>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {tokensWithMsgs.slice(0, 6).map((t) => {
                const unread = t.unread_for_doctor_count ?? 0;
                const needsReply = unread > 0 || t.latest_message_sender_role === 'Patient';
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => openMessages(t)}
                    className={`text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                      unread > 0
                        ? 'border-[#16A36A]/50 bg-emerald-50/60 dark:bg-emerald-950/30 hover:bg-emerald-50 dark:hover:bg-emerald-950/45'
                        : 'border-slate-200 dark:border-[#2B3B52] bg-[#F8FAFC] dark:bg-[#0E192A] hover:bg-[#EAF3FF]/60 dark:hover:bg-[#1B2B45]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#123B66] dark:text-[#F3F6FC]">
                        {t.token_number} · {t.patient_name || t.patient_reference}
                      </span>
                      {needsReply && (
                        <span className="text-[10px] font-bold text-[#0F6E47] dark:text-[#6EE7B7]">
                          {unread > 0 ? 'New' : 'Reply'}
                        </span>
                      )}
                    </div>
                    {t.latest_message_preview && (
                      <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1] line-clamp-1 mt-1">
                        {t.latest_message_sender_role === 'Patient' ? 'Patient: ' : 'You: '}
                        {t.latest_message_preview}
                      </p>
                    )}
                    <p className="text-[10px] text-[#64748B] dark:text-[#9FB0C7] mt-1 font-medium">
                      {t.queue_status} · {t.message_count ?? 0} message(s) — Open &amp; Reply
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Current Active Patient Cards */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-sm font-bold text-[#123B66] dark:text-[#F3F6FC]">
              In Consultation
            </h2>
            {hasActiveConsult && (
              <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#16A36A]/15 text-[#0F6E47] dark:text-[#6EE7B7]">
                Active ({inConsultTokens.length})
              </span>
            )}
          </div>

          {hasActiveConsult ? (
            <div className="divide-y divide-slate-100 dark:divide-[#24344C]">
              {inConsultTokens.map((active) => {
                const isBusy = busyId === active.id;
                return (
                  <div key={active.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <p className="font-mono text-4xl font-bold text-[#123B66] dark:text-[#F3F6FC] tabular-nums">
                        {active.token_number}
                      </p>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[#EAF3FF] dark:bg-[#183B68] text-[#1769E0] dark:text-[#93C5FD]">
                        {active.queue_status}
                      </span>
                      {active.is_demo && (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          DEMO
                        </span>
                      )}
                    </div>
                    <p className="mt-2 font-semibold text-[#172B4D] dark:text-[#E2EEFF]">
                      {active.patient_name}
                      {active.patient_age !== undefined ? ` · ${active.patient_age} yrs` : ''}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#9FB0C7] mt-0.5">
                      {active.department_name}
                      {active.floor_room ? ` · ${active.floor_room}` : ''}
                    </p>
                    {active.visit_reason && (
                      <p className="text-sm text-[#475569] dark:text-[#CBD5E1] mt-1.5">
                        {active.visit_reason}
                      </p>
                    )}
                    {active.priority === 'Emergency' && (
                      <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#DC4545] dark:text-[#FCA5A5]">
                        <Flag className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Emergency Priority{active.priority_note ? `: ${active.priority_note}` : ''}
                        </span>
                      </p>
                    )}
                    <p className="text-xs text-[#64748B] dark:text-[#9FB0C7] mt-2 font-mono">
                      Started {formatTime(active.consultation_started_at)} · Ref{' '}
                      {active.patient_reference}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateStatus(active, 'Completed', 'Consultation completed')}
                        className="inline-flex h-8 items-center gap-1.5 px-3.5 text-xs font-semibold text-white bg-[#16A36A] rounded-lg hover:bg-[#128557] active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                      >
                        {isBusy && busyAction === 'Completed' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        Complete Consultation
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openMessages(active)}
                        title="Open in-app patient message log"
                        className="inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold text-[#1769E0] dark:text-[#60A5FA] bg-white dark:bg-[#0E192A] border border-slate-300 dark:border-[#2B3B52] rounded-lg hover:bg-[#EAF3FF] dark:hover:bg-[#1B2B45] active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Message
                        {(active.message_count ?? 0) > 0 && (
                          <span className="font-mono text-[10px] px-1 rounded bg-[#EAF3FF] dark:bg-[#183B68]">
                            {active.message_count}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openCancelDialog(active)}
                        title="Cancel this queue entry"
                        className="inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold text-[#DC4545] dark:text-[#FCA5A5] bg-white dark:bg-[#0E192A] border border-[#DC4545]/35 dark:border-[#DC4545]/50 rounded-lg hover:bg-[#DC4545]/10 active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Cancel Queue
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-[#64748B] dark:text-[#9FB0C7] py-6">
              No consultation is currently active. Start a called patient or call the next token.
            </p>
          )}
        </div>

        <div className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl p-6">
          <h2 className="font-display text-sm font-bold text-[#123B66] dark:text-[#F3F6FC] mb-4">
            Called — Arrival Grace Countdown
          </h2>
          {calledTokens.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-[#24344C]">
              {calledTokens.map((t) => {
                const countdown = formatCountdown(t.grace_expires_at, nowMs);
                const isBusy = busyId === t.id;
                return (
                  <div key={t.id} className="py-3 first:pt-0 last:pb-0 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="font-mono text-2xl font-bold text-[#B45309] dark:text-[#FCD34D] tabular-nums">
                            {t.token_number}
                          </p>
                          {t.is_demo && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              DEMO
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-medium text-[#172B4D] dark:text-[#E2EEFF] break-words">
                          {t.patient_name}
                          {t.patient_age !== undefined ? ` · ${t.patient_age} yrs` : ''}
                        </p>
                        {t.priority === 'Emergency' && (
                          <p className="text-xs font-medium text-[#DC4545] dark:text-[#FCA5A5] mt-0.5 flex items-center gap-1">
                            <Flag className="w-3 h-3 shrink-0" />
                            <span>
                              Emergency{t.priority_note ? `: ${t.priority_note}` : ''}
                            </span>
                          </p>
                        )}
                        {t.extension_minutes > 0 && (
                          <p className="text-xs text-[#16A36A] dark:text-[#4ADE80] font-medium mt-0.5">
                            Extended +{t.extension_minutes}m · {t.extension_reason}
                          </p>
                        )}
                      </div>
                      {countdown && (
                        <div className="text-right shrink-0">
                          <p className="text-[10px] font-semibold text-[#B45309] dark:text-[#FCD34D]">
                            Grace Left
                          </p>
                          <p className="font-mono text-2xl font-bold text-[#B45309] dark:text-[#FCD34D] tabular-nums">
                            {countdown}
                          </p>
                        </div>
                      )}
                    </div>
                    {hasActiveConsult && (
                      <p className="text-[11px] text-[#B45309] dark:text-[#FCD34D]">
                        Complete or cancel the active consultation before starting another patient.
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isBusy || hasActiveConsult}
                        title={
                          hasActiveConsult
                            ? 'Complete or cancel the active consultation first'
                            : 'Start consultation for this patient'
                        }
                        onClick={() => updateStatus(t, 'In Consultation', 'Patient arrived')}
                        className="inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#123B66] dark:bg-[#1769E0] rounded-lg hover:bg-[#1769E0] dark:hover:bg-[#1262CA] active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                      >
                        {isBusy && busyAction === 'In Consultation' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        Start Consultation
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        title="Extend waiting grace period"
                        onClick={() => openExtendDialog(t, 'Patient confirmed on the way')}
                        className="inline-flex h-8 items-center gap-1.5 px-2.5 text-xs font-semibold text-[#1769E0] dark:text-[#93C5FD] bg-[#EAF3FF] dark:bg-[#183B68] rounded-lg hover:bg-[#1769E0]/15 active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        Extend Wait
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        title="Open in-app patient message log"
                        onClick={() => openMessages(t)}
                        className="inline-flex h-8 items-center gap-1.5 px-2.5 text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] bg-white dark:bg-[#0E192A] border border-slate-300 dark:border-[#2B3B52] rounded-lg hover:bg-slate-50 dark:hover:bg-[#1B2B45] active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Message
                        {(t.message_count ?? 0) > 0 && (
                          <span className="font-mono text-[10px] text-[#1769E0] dark:text-[#60A5FA]">
                            ({t.message_count})
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        title="Skip this token temporarily"
                        onClick={() => updateStatus(t, 'Skipped', 'Temporarily skipped by doctor')}
                        className="inline-flex h-8 items-center gap-1.5 px-2.5 text-xs font-semibold text-[#7C3AED] dark:text-[#C4B5FD] bg-white dark:bg-[#0E192A] border border-slate-300 dark:border-[#2B3B52] rounded-lg hover:bg-slate-50 dark:hover:bg-[#1B2B45] active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        Skip
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        title="Mark patient as No Show"
                        onClick={() => updateStatus(t, 'No Show', 'Marked No Show manually')}
                        className="inline-flex h-8 items-center gap-1.5 px-2.5 text-xs font-medium text-[#475569] dark:text-[#9FB0C7] bg-white dark:bg-[#0E192A] border border-slate-300 dark:border-[#2B3B52] rounded-lg hover:bg-slate-50 dark:hover:bg-[#1B2B45] active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                      >
                        No Show
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        title="Cancel this queue entry"
                        onClick={() => openCancelDialog(t)}
                        className="inline-flex h-8 items-center gap-1.5 px-2.5 text-xs font-semibold text-[#DC4545] dark:text-[#FCA5A5] bg-white dark:bg-[#0E192A] border border-[#DC4545]/35 rounded-lg hover:bg-[#DC4545]/10 active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Cancel
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-[#64748B] dark:text-[#9FB0C7] py-6">
              No called patients right now. Click &ldquo;Call Next Patient&rdquo; to start the arrival grace timer.
            </p>
          )}
        </div>
      </div>

      {/* Waiting Queue Table */}
      <div className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#2B3B52] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display font-bold text-[#123B66] dark:text-[#F3F6FC]">Waiting Queue</h2>
            {selectedWaitingIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-semibold text-[#1769E0] dark:text-[#93C5FD]">
                  {selectedWaitingIds.length} selected
                </span>
                <button
                  type="button"
                  disabled={batchActionBusy}
                  onClick={() => void handleBatchStatus('Called')}
                  className="inline-flex h-7 items-center gap-1 px-2.5 rounded-md font-semibold text-white bg-[#1769E0] hover:bg-[#123B66] disabled:opacity-50 cursor-pointer"
                >
                  {batchActionBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <PhoneCall className="w-3 h-3" />}
                  Call Selected
                </button>
                <button
                  type="button"
                  disabled={batchActionBusy}
                  onClick={() => void handleBatchStatus('Skipped')}
                  className="inline-flex h-7 items-center gap-1 px-2.5 rounded-md font-semibold text-[#7C3AED] dark:text-[#C4B5FD] bg-white dark:bg-[#0E192A] border border-slate-300 dark:border-[#2B3B52] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  <SkipForward className="w-3 h-3" />
                  Skip Selected
                </button>
                <button
                  type="button"
                  disabled={batchActionBusy}
                  onClick={() => setSelectedWaitingIds([])}
                  className="h-7 px-2 text-[#64748B] dark:text-[#9FB0C7] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>
          <span className="text-xs text-[#64748B] dark:text-[#9FB0C7] tabular-nums">
            {waitingTokens.length} waiting
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#2B3B52] bg-[#F8FAFC] dark:bg-[#0E192A] text-xs font-semibold text-[#64748B] dark:text-[#9FB0C7]">
                <th className="py-3 px-3 w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all waiting patients"
                    disabled={waitingTokens.length === 0 || busyId !== null}
                    checked={
                      waitingTokens.length > 0 &&
                      waitingTokens.every((t) => selectedWaitingIds.includes(t.id))
                    }
                    onChange={(e) =>
                      setSelectedWaitingIds(
                        e.target.checked ? waitingTokens.map((t) => t.id) : [],
                      )
                    }
                    className="h-4 w-4 rounded border-slate-300 accent-[#1769E0] cursor-pointer"
                  />
                </th>
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Token</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Issued</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#24344C]">
              {!loading &&
                waitingTokens.map((t, idx) => {
                  const isBusy = busyId === t.id;
                  const isSelected = selectedWaitingIds.includes(t.id);
                  return (
                    <tr
                      key={t.id}
                      className={
                        isSelected
                          ? 'bg-[#EAF3FF]/45 dark:bg-[#13294B]/45'
                          : 'hover:bg-slate-50 dark:hover:bg-[#182740]'
                      }
                    >
                      <td className="py-3.5 px-3">
                        <input
                          type="checkbox"
                          aria-label={`Select patient ${t.patient_name || t.token_number}`}
                          disabled={isBusy || batchActionBusy}
                          checked={isSelected}
                          onChange={() => toggleSelectWaiting(t.id)}
                          className="h-4 w-4 rounded border-slate-300 accent-[#1769E0] cursor-pointer"
                        />
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#64748B] dark:text-[#9FB0C7] tabular-nums">
                        #{idx + 1}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-[#123B66] dark:text-[#F3F6FC] tabular-nums whitespace-nowrap">
                        {t.token_number}
                        {t.priority === 'Emergency' && (
                          <span className="ml-2 font-sans text-xs font-semibold text-[#DC4545] dark:text-[#FCA5A5]">
                            Priority
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-[#172B4D] dark:text-[#E2EEFF]">
                            {t.patient_name}
                          </span>
                          {t.is_demo && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                              DEMO
                            </span>
                          )}
                          {t.priority_category && t.priority_category !== 'Standard' && t.priority !== 'Emergency' && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#EAF3FF] text-[#1769E0] dark:bg-[#183B68] dark:text-[#93C5FD]">
                              {t.priority_category}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#64748B] dark:text-[#9FB0C7]">
                          {t.visit_reason || t.patient_reference}
                        </div>
                        {t.priority === 'Emergency' && t.priority_note && (
                          <div className="text-[11px] font-medium text-[#DC4545] dark:text-[#FCA5A5] mt-0.5 flex items-center gap-1">
                            <Flag className="w-3 h-3 shrink-0" />
                            <span>{t.priority_note}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#475569] dark:text-[#CBD5E1] whitespace-nowrap">
                        {t.department_name || queueData?.department?.name || 'OPD'}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#64748B] dark:text-[#9FB0C7] tabular-nums whitespace-nowrap">
                        {formatTime(t.issued_at)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            title={`Call token ${t.token_number}`}
                            onClick={() => updateStatus(t, 'Called', 'Called by doctor')}
                            className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold rounded-md text-[#1769E0] dark:text-[#93C5FD] bg-[#EAF3FF] dark:bg-[#183B68] hover:bg-[#1769E0] hover:text-white active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                          >
                            {isBusy && busyAction === 'Called' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <PhoneCall className="w-3.5 h-3.5" />
                            )}
                            Call
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            title="Open in-app message log"
                            onClick={() => openMessages(t)}
                            className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold rounded-md text-[#123B66] dark:text-[#E2EEFF] bg-white dark:bg-[#0E192A] border border-slate-300 dark:border-[#2B3B52] hover:bg-slate-100 dark:hover:bg-[#1B2B45] active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Message
                            {(t.message_count ?? 0) > 0 && (
                              <span className="font-mono text-[10px] text-[#1769E0] dark:text-[#60A5FA]">
                                ({t.message_count})
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            title="Temporarily skip token"
                            onClick={() => updateStatus(t, 'Skipped', 'Skipped by doctor')}
                            className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold rounded-md text-[#7C3AED] dark:text-[#C4B5FD] bg-white dark:bg-[#0E192A] border border-slate-300 dark:border-[#2B3B52] hover:bg-slate-100 dark:hover:bg-[#1B2B45] active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                            Skip
                          </button>
                          {t.priority !== 'Emergency' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              title="Escalate to Emergency priority"
                              onClick={() => {
                                setEmergencyNote('');
                                setEmergencyModalToken(t);
                              }}
                              className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold rounded-md text-[#B45309] dark:text-[#FCD34D] bg-amber-50 dark:bg-amber-950/35 border border-amber-300/70 dark:border-amber-700/60 hover:bg-amber-100 dark:hover:bg-amber-900/50 active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                            >
                              <Flag className="w-3.5 h-3.5" />
                              Priority
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            title="Cancel this queue entry"
                            onClick={() => openCancelDialog(t)}
                            className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold rounded-md text-[#DC4545] dark:text-[#FCA5A5] bg-white dark:bg-[#0E192A] border border-[#DC4545]/35 dark:border-[#DC4545]/50 hover:bg-[#DC4545]/10 active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Cancel
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              {!loading && waitingTokens.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#64748B] dark:text-[#9FB0C7]">
                    Queue is clear. No patients waiting right now.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Closed / Skipped / No-Show Table */}
      <div className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#2B3B52] flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-bold text-[#123B66] dark:text-[#F3F6FC]">
            Completed, Skipped &amp; No-Show Today
          </h2>
          <span className="text-xs text-[#64748B] dark:text-[#9FB0C7] tabular-nums">
            {completedTokens.length} record{completedTokens.length === 1 ? '' : 's'}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#2B3B52] bg-[#F8FAFC] dark:bg-[#0E192A] text-xs font-semibold text-[#64748B] dark:text-[#9FB0C7]">
                <th className="py-3 px-4">Token</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4">Closed</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#24344C]">
              {completedTokens.map((t) => {
                const canRecover = t.queue_status === 'Skipped' || t.queue_status === 'No Show';
                const canCancel = t.queue_status === 'Skipped' || t.queue_status === 'No Show';
                const isBusy = busyId === t.id;
                return (
                  <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-[#182740]">
                    <td className="py-3 px-4 font-mono font-semibold text-[#123B66] dark:text-[#F3F6FC] tabular-nums whitespace-nowrap">
                      {t.token_number}
                    </td>
                    <td className="py-3 px-4 text-[#172B4D] dark:text-[#E2EEFF] whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span>{t.patient_name}</span>
                        {t.is_demo && (
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            DEMO
                          </span>
                        )}
                      </div>
                    </td>
                    <td className={`py-3 px-4 font-semibold whitespace-nowrap ${statusTextClass(t.queue_status)}`}>
                      {t.queue_status}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#64748B] dark:text-[#9FB0C7] max-w-xs">
                      {t.status_reason || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#64748B] dark:text-[#9FB0C7] tabular-nums whitespace-nowrap">
                      {formatTime(t.completed_at)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {canRecover && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              title="Return patient to Waiting queue"
                              onClick={() => handleRequeue(t)}
                              className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold rounded-md text-[#0F6E47] dark:text-[#6EE7B7] bg-[#16A36A]/10 hover:bg-[#16A36A]/20 active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                            >
                              {isBusy && busyAction === 'requeue' ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <RotateCcw className="w-3.5 h-3.5" />
                              )}
                              Re-Queue
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              title="Extend waiting grace period and re-call"
                              onClick={() =>
                                openExtendDialog(t, 'Patient arrived late — grace allowance extended')
                              }
                              className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold rounded-md text-[#1769E0] dark:text-[#93C5FD] bg-[#EAF3FF] dark:bg-[#183B68] hover:bg-[#1769E0]/15 active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                            >
                              <Clock className="w-3.5 h-3.5" />
                              Extend Wait
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          title="Open in-app message log"
                          onClick={() => openMessages(t)}
                          className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold rounded-md text-[#123B66] dark:text-[#E2EEFF] bg-white dark:bg-[#0E192A] border border-slate-300 dark:border-[#2B3B52] hover:bg-slate-100 dark:hover:bg-[#1B2B45] active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Message
                          {(t.message_count ?? 0) > 0 && (
                            <span className="font-mono text-[10px] text-[#1769E0] dark:text-[#60A5FA]">
                              ({t.message_count})
                            </span>
                          )}
                        </button>
                        {canCancel && (
                          <button
                            type="button"
                            disabled={isBusy}
                            title="Cancel this queue entry"
                            onClick={() => openCancelDialog(t)}
                            className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold rounded-md text-[#DC4545] dark:text-[#FCA5A5] bg-white dark:bg-[#0E192A] border border-[#DC4545]/35 dark:border-[#DC4545]/50 hover:bg-[#DC4545]/10 active:scale-[0.97] disabled:opacity-50 transition-all cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Cancel Queue
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {completedTokens.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-[#64748B] dark:text-[#9FB0C7]">
                    No completed, skipped, or no-show tokens recorded yet today.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cancel Confirmation Modal */}
      {cancelToken && (
        <div
          className="fixed inset-0 z-50 bg-[#050C1A]/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-modal-title"
        >
          <form
            onSubmit={handleConfirmCancel}
            className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl max-w-md w-full p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#DC4545] shrink-0 mt-0.5" />
              <div>
                <h3
                  id="cancel-modal-title"
                  className="font-display text-lg font-bold text-[#123B66] dark:text-[#F3F6FC]"
                >
                  Cancel Queue Entry
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#9FB0C7] mt-1">
                  This action marks the token as <strong>Cancelled</strong> and preserves the record in audit history.
                </p>
              </div>
            </div>

            <div className="rounded-lg bg-[#F8FAFC] dark:bg-[#0E192A] border border-slate-200 dark:border-[#2B3B52] p-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#9FB0C7]">Patient</span>
                <span className="font-semibold text-[#172B4D] dark:text-[#F3F6FC]">
                  {cancelToken.patient_name || cancelToken.patient_reference}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#9FB0C7]">Token</span>
                <span className="font-mono font-bold text-[#123B66] dark:text-[#93C5FD]">
                  {cancelToken.token_number}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#9FB0C7]">Current Status</span>
                <span className={`font-semibold ${statusTextClass(cancelToken.queue_status)}`}>
                  {cancelToken.queue_status}
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="cancel-reason"
                className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1"
              >
                Cancellation Reason (Optional — recorded in audit log)
              </label>
              <input
                id="cancel-reason"
                type="text"
                maxLength={200}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g., Patient left clinic, rescheduled visit"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC] text-sm"
              />
            </div>

            {cancelError && (
              <div className="p-2.5 rounded-lg border border-[#DC4545]/30 bg-[#DC4545]/5 dark:bg-red-950/35 text-xs text-[#DC4545] dark:text-[#FCA5A5]">
                {cancelError}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={busyId === cancelToken.id}
                onClick={() => setCancelToken(null)}
                className="px-4 py-2 text-sm text-[#64748B] dark:text-[#9FB0C7] hover:bg-slate-100 dark:hover:bg-[#1B2B45] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                Keep Token
              </button>
              <button
                type="submit"
                disabled={busyId === cancelToken.id}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#DC4545] hover:bg-[#B91C1C] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {busyId === cancelToken.id && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirm Cancellation
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Extend Waiting Allowance Modal */}
      {extendToken && (
        <div
          className="fixed inset-0 z-50 bg-[#050C1A]/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmExtend}
            className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl max-w-md w-full p-6 shadow-xl space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-[#123B66] dark:text-[#F3F6FC]">
              Extend Waiting Allowance ({extendToken.token_number})
            </h3>
            <div className="rounded-lg bg-[#EAF3FF]/60 dark:bg-[#13294B]/60 border border-[#1769E0]/20 dark:border-[#38BDF8]/25 p-3 text-xs text-[#123B66] dark:text-[#E2EEFF] space-y-1">
              <div className="flex justify-between">
                <span>Patient</span>
                <span className="font-semibold">{extendToken.patient_name}</span>
              </div>
              <div className="flex justify-between">
                <span>Current Status</span>
                <span className="font-semibold">{extendToken.queue_status}</span>
              </div>
              <div className="flex justify-between">
                <span>Current Grace Left</span>
                <span className="font-mono font-semibold">
                  {extendToken.grace_expires_at
                    ? formatCountdown(extendToken.grace_expires_at, nowMs) || 'Expired'
                    : extendToken.queue_status === 'Skipped' || extendToken.queue_status === 'No Show'
                      ? 'None (will re-call token)'
                      : 'Standard'}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Already Extended</span>
                <span className="font-mono font-semibold">+{extendToken.extension_minutes} min</span>
              </div>
            </div>
            <p className="text-xs text-[#64748B] dark:text-[#9FB0C7]">
              Prevents automatic no-show expiry and records the extension in the in-app message log.
            </p>
            <div>
              <label htmlFor="ext-min" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">
                Additional Minutes (1–30)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {[3, 5, 10, 15].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setExtendMins(String(m))}
                    className={`px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer ${
                      Number(extendMins) === m
                        ? 'bg-[#1769E0] text-white border-[#1769E0]'
                        : 'bg-white dark:bg-[#0E192A] text-[#123B66] dark:text-[#E2EEFF] border-slate-300 dark:border-[#2B3B52]'
                    }`}
                  >
                    +{m}m
                  </button>
                ))}
              </div>
              <input
                id="ext-min"
                type="number"
                min={1}
                max={30}
                required
                value={extendMins}
                onChange={(e) => setExtendMins(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#2B3B52] text-sm bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC]"
              />
            </div>
            <div>
              <label htmlFor="ext-reason" className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1">
                Reason (Recorded in Audit Log)
              </label>
              <input
                id="ext-reason"
                type="text"
                required
                maxLength={200}
                value={extendReason}
                onChange={(e) => setExtendReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC] text-sm"
              />
            </div>
            {extendError && (
              <div className="p-2.5 rounded-lg border border-[#DC4545]/30 bg-[#DC4545]/5 dark:bg-red-950/35 text-xs text-[#DC4545] dark:text-[#FCA5A5]">
                {extendError}
              </div>
            )}
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={busyId === extendToken.id}
                onClick={() => setExtendToken(null)}
                className="px-4 py-2 text-sm text-[#64748B] dark:text-[#9FB0C7] hover:bg-slate-100 dark:hover:bg-[#1B2B45] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === extendToken.id}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] disabled:opacity-50 cursor-pointer"
              >
                {busyId === extendToken.id && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Extension
              </button>
            </div>
          </form>
        </div>
      )}

      {/* In-App Patient Messaging Modal */}
      {msgToken && (
        <div
          className="fixed inset-0 z-50 bg-[#050C1A]/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl max-w-lg w-full p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-base font-bold text-[#123B66] dark:text-[#F3F6FC]">
                    Message {msgToken.patient_name || msgToken.patient_reference}
                  </h3>
                  <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-[#EAF3FF] dark:bg-[#183B68] text-[#1769E0] dark:text-[#93C5FD]">
                    {msgToken.token_number}
                  </span>
                  <span className={`text-xs font-semibold ${statusTextClass(msgToken.queue_status)}`}>
                    {msgToken.queue_status}
                  </span>
                </div>
                <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-[#B45309] dark:text-[#FCD34D] bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 px-2 py-0.5 rounded">
                  <Info className="w-3 h-3 shrink-0" />
                  {getStoragePersistenceLabel(storageKind)} · {msgToken.is_demo ? 'Static demo patient (no automatic replies)' : 'External SMS/WhatsApp not connected'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close messaging dialog"
                onClick={() => setMsgToken(null)}
                className="p-1 text-[#64748B] dark:text-[#9FB0C7] hover:bg-slate-100 dark:hover:bg-[#1B2B45] rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-64 min-h-28 overflow-y-auto overscroll-contain space-y-2 border-y border-slate-100 dark:border-[#24344C] py-3">
              {msgLoading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#64748B] dark:text-[#9FB0C7]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading conversation…
                </div>
              ) : messages.length === 0 ? (
                <p className="text-xs text-center text-[#64748B] dark:text-[#9FB0C7] py-6">
                  No messages yet for {msgToken.token_number}. Send a quick update below.
                </p>
              ) : (
                messages.map((m) => {
                  const isStaff = m.sender_role === 'Doctor' || m.sender_role === 'Receptionist' || m.sender_role === 'Admin';
                  const isPatient = m.sender_role === 'Patient';
                  return (
                    <div
                      key={m.id}
                      className={`p-2.5 rounded-lg border text-xs ${
                        isStaff
                          ? 'bg-[#EAF3FF]/70 dark:bg-[#13294B]/70 border-[#1769E0]/20 dark:border-[#38BDF8]/25 ml-6'
                          : isPatient
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/50 mr-6'
                            : 'bg-[#F8FAFC] dark:bg-[#0E192A] border-slate-200 dark:border-[#2B3B52]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-0.5">
                        <span>
                          {m.sender_name}{' '}
                          <span className="font-normal text-[10px] text-[#64748B] dark:text-[#9FB0C7]">
                            ({m.sender_role})
                          </span>
                        </span>
                        <span className="font-mono font-normal text-[10px] text-[#64748B] dark:text-[#9FB0C7] whitespace-nowrap">
                          {formatTime(m.created_at)}
                        </span>
                      </div>
                      <p className="text-[#172B4D] dark:text-[#CBD5E1]">{m.body}</p>
                      <p className="mt-1 text-[10px] text-[#64748B] dark:text-[#9FB0C7]">
                        Saved in-app notification
                      </p>
                    </div>
                  );
                })
              )}
            </div>

            {msgError && (
              <div className="p-2.5 rounded-lg border border-[#DC4545]/30 bg-[#DC4545]/5 dark:bg-red-950/35 text-xs text-[#DC4545] dark:text-[#FCA5A5] flex flex-wrap items-center justify-between gap-2">
                <span>{msgError}</span>
                {replyText.trim() && (
                  <button
                    type="button"
                    disabled={msgSending}
                    onClick={() => void handleSendReply(replyText)}
                    className="px-2 py-0.5 rounded bg-[#DC4545] text-white text-[10px] font-semibold cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
            {msgSuccess && (
              <div className="p-2 rounded-lg border border-[#16A36A]/30 bg-[#16A36A]/10 text-xs text-[#0F6E47] dark:text-[#6EE7B7] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {msgSuccess}
              </div>
            )}

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#9FB0C7]">
                Quick Templates
              </p>
              <div className="flex flex-wrap gap-1.5">
                {messagePresets.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={msgSending}
                    onClick={() => handleSendReply(preset.text)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-[#EAF3FF] dark:bg-[#183B68] text-[#1769E0] dark:text-[#93C5FD] rounded hover:bg-[#1769E0]/15 disabled:opacity-50 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendReply(replyText);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                maxLength={280}
                value={replyText}
                disabled={msgSending}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a message to save to patient log…"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC] text-xs disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={msgSending || !replyText.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1769E0] hover:bg-[#123B66] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {msgSending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                Send
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Emergency Escalation Modal (Optional Reason + Quick Picks) */}
      {emergencyModalToken && (
        <div
          className="fixed inset-0 z-50 bg-[#050C1A]/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="emergency-modal-title"
        >
          <form
            onSubmit={handleConfirmEmergency}
            className="bg-white dark:bg-[#131F33] border border-slate-200 dark:border-[#2B3B52] rounded-xl max-w-md w-full p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <Flag className="w-5 h-5 text-[#DC4545] shrink-0 mt-0.5" />
              <div>
                <h3
                  id="emergency-modal-title"
                  className="font-display text-lg font-bold text-[#123B66] dark:text-[#F3F6FC]"
                >
                  Authorize Emergency Priority
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#9FB0C7] mt-1">
                  Escalate <span className="font-mono font-bold">{emergencyModalToken.token_number}</span>{' '}
                  ahead of standard waiting tokens. Recorded for authorized staff only and never shown on public displays.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#9FB0C7]">
                Quick-pick triage reason (optional)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {EMERGENCY_REASON_PRESETS.map((reason) => {
                  const active = emergencyNote === reason;
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setEmergencyNote(active ? '' : reason)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#DC4545] text-white border-[#DC4545]'
                          : 'bg-[#F8FAFC] dark:bg-[#0E192A] text-[#334155] dark:text-[#CBD5E1] border-slate-200 dark:border-[#2B3B52] hover:border-[#DC4545]/50'
                      }`}
                    >
                      {reason}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="emergency-reason-input"
                className="block text-xs font-semibold text-[#123B66] dark:text-[#E2EEFF] mb-1"
              >
                Triage Reason <span className="font-normal text-[#64748B] dark:text-[#9FB0C7]">(optional)</span>
              </label>
              <input
                id="emergency-reason-input"
                type="text"
                maxLength={200}
                value={emergencyNote}
                onChange={(e) => setEmergencyNote(e.target.value)}
                placeholder="Leave blank or enter custom clinical reason"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] text-[#172B4D] dark:text-[#F3F6FC] text-sm"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={busyId === emergencyModalToken.id}
                onClick={() => {
                  setEmergencyNote('');
                  setEmergencyModalToken(null);
                }}
                className="h-9 px-4 text-sm font-medium text-[#64748B] dark:text-[#9FB0C7] hover:bg-slate-100 dark:hover:bg-[#1B2B45] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === emergencyModalToken.id}
                className="inline-flex h-9 items-center gap-1.5 px-4 text-sm font-semibold text-white bg-[#DC4545] hover:bg-[#B91C1C] rounded-lg disabled:opacity-50 active:scale-[0.97] transition-all cursor-pointer"
              >
                {busyId === emergencyModalToken.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Flag className="w-4 h-4" />
                )}
                Confirm Priority
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
