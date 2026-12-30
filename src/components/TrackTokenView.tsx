import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Hash,
  Info,
  Lock,
  MapPin,
  MessageSquare,
  Navigation,
  PhoneCall,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Siren,
  Stethoscope,
  Ticket,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  apiRequest,
  ApiError,
  getSavedPatientSlips,
  isLocalDemoModeActive,
  type SavedPatientSlip,
} from '../lib/api';
import {
  formatCountdown,
  formatTime,
  statusTextClass,
  type AppView,
} from '../lib/format';
import type {
  QueueMessage,
  QueueSettings,
  QueueStatusHistoryEntry,
  QueueToken,
  TokenStatus,
} from '../types';
import { QueueProgressTracker } from './track/QueueProgressTracker';
import {
  formatDateOnly,
  formatTimeWithSeconds,
  formatWaitRange,
  getFindPlaceCodeForToken,
  getTokenStatusMeta,
  isTerminalStatus,
} from './track/TrackTokenUtils';
import { useQueueRealtime } from '../lib/realtime';
import {
  buildTrackingUrl,
  downloadTicketPng,
  type ParsedQrTicket,
} from '../lib/qrTicket';
import { QrScannerModal } from './QrScannerModal';
import { SmartEtaCard } from './SmartEtaCard';
import { NotificationPreferencesPanel } from './NotificationPreferencesPanel';
import { dispatchLocalBrowserNotification } from '../lib/notifications';
import smartHospitalHero from '../assets/images/smart_hospital_hero_1798365599373.jpg';

interface TrackTokenViewProps {
  initialTrackingToken?: string | null;
  onNavigateToLocation: (locationCode: string) => void;
  onGoRegister: () => void;
  onNavigate?: (view: AppView) => void;
}

interface PrivateLookupResponse {
  token: QueueToken;
  history: QueueStatusHistoryEntry[];
  messages: QueueMessage[];
  grace_settings?: QueueSettings;
}

interface PublicStatusResponse {
  token: QueueToken;
  privacy_mode: 'public-status-only';
}

interface DemoSlipItem {
  token_number: string;
  tracking_token: string;
}

interface TransitionToast {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
  title: string;
  body: string;
}

type ErrorKind = 'empty' | 'not-found' | 'network' | 'generic' | null;

const POLL_INTERVAL_MS = 4000;

export function TrackTokenView({
  initialTrackingToken,
  onNavigateToLocation,
  onGoRegister,
  onNavigate,
}: TrackTokenViewProps) {
  const [trackingToken, setTrackingToken] = useState<string>(initialTrackingToken || '');
  const [publicQuery, setPublicQuery] = useState('');
  const [privateResult, setPrivateResult] = useState<PrivateLookupResponse | null>(null);
  const [publicResult, setPublicResult] = useState<QueueToken | null>(null);
  const [savedSlips, setSavedSlips] = useState<SavedPatientSlip[]>(() =>
    getSavedPatientSlips(),
  );
  const [demoSlips, setDemoSlips] = useState<DemoSlipItem[]>([]);

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorKind, setErrorKind] = useState<ErrorKind>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pollWarning, setPollWarning] = useState<string | null>(null);
  const [lastUpdatedIso, setLastUpdatedIso] = useState<string | null>(null);
  const [lastLookup, setLastLookup] = useState<{ mode: 'public' | 'private'; value: string } | null>(null);

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [msgText, setMsgText] = useState('');
  const [msgError, setMsgError] = useState<string | null>(null);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [toast, setToast] = useState<TransitionToast | null>(null);
  const [showCallModal, setShowCallModal] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [downloadingTicket, setDownloadingTicket] = useState(false);
  const [downloadTicketError, setDownloadTicketError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [isLocalDemo, setIsLocalDemo] = useState(false);

  // Refs to guarantee single non-overlapping polling & prevent stale responses overwriting fresh state
  const requestSeqRef = useRef(0);
  const inFlightRef = useRef(false);
  const prevSnapshotRef = useRef<{
    tokenId: string;
    status: TokenStatus;
    approachingNotified: boolean;
  } | null>(null);
  const detailsRef = useRef<HTMLDivElement>(null);
  const qrPlateRef = useRef<HTMLDivElement | null>(null);

  // Load demo quick-preview slips (prototype convenience) & detect browser-local demo mode
  useEffect(() => {
    let active = true;
    isLocalDemoModeActive()
      .then((flag) => {
        if (active) setIsLocalDemo(flag);
      })
      .catch(() => undefined);
    apiRequest<DemoSlipItem[]>('/public/demo-slips')
      .then((rows) => {
        if (active) setDemoSlips(rows);
      })
      .catch(() => {
        if (active) setDemoSlips([]);
      });
    return () => {
      active = false;
    };
  }, []);

  // Auto-dismiss transition toast after 7 seconds
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(t);
  }, [toast]);

  // Allow dismissing the emergency call confirmation modal with Escape
  useEffect(() => {
    if (!showCallModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCallModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCallModal]);

  const evaluateTransitionNotification = useCallback((nextToken: QueueToken) => {
    const prev = prevSnapshotRef.current;

    if (!prev || prev.tokenId !== nextToken.id) {
      prevSnapshotRef.current = {
        tokenId: nextToken.id,
        status: nextToken.queue_status,
        approachingNotified:
          nextToken.queue_status === 'Waiting' &&
          typeof nextToken.patients_ahead === 'number' &&
          nextToken.patients_ahead <= 2,
      };
      return;
    }

    if (prev.status !== nextToken.queue_status) {
      const nextStatus = nextToken.queue_status;
      if (nextStatus === 'Called' || nextStatus === 'In Consultation') {
        const title = `Token ${nextToken.token_number} — Now Being Served`;
        const body = `Please proceed to ${nextToken.room_label || nextToken.floor_room || 'your assigned room'}.`;
        setToast({
          id: `${nextToken.id}-${nextStatus}-${Date.now()}`,
          tone: 'success',
          title: 'Your token is now being served.',
          body,
        });
        void dispatchLocalBrowserNotification({
          eventType: 'called_by_doctor',
          title,
          body,
          tag: `alb-called-${nextToken.id}`,
          url: '/track',
        });
      } else if (nextStatus === 'Completed') {
        setToast({
          id: `${nextToken.id}-${nextStatus}-${Date.now()}`,
          tone: 'success',
          title: 'Consultation completed.',
          body: 'Your consultation has been marked as completed.',
        });
        void dispatchLocalBrowserNotification({
          eventType: 'queue_updated',
          title: `Token ${nextToken.token_number} Completed`,
          body: 'Your consultation has been marked as completed.',
          tag: `alb-status-${nextToken.id}-${nextStatus}`,
          url: '/track',
        });
      } else if (nextStatus === 'Cancelled' || nextStatus === 'No Show') {
        setToast({
          id: `${nextToken.id}-${nextStatus}-${Date.now()}`,
          tone: 'danger',
          title: `Token marked ${nextStatus}.`,
          body: 'This token is no longer active in the queue.',
        });
        void dispatchLocalBrowserNotification({
          eventType: 'queue_updated',
          title: `Token ${nextToken.token_number} — ${nextStatus}`,
          body: 'This token is no longer active in the queue.',
          tag: `alb-status-${nextToken.id}-${nextStatus}`,
          url: '/track',
        });
      } else {
        setToast({
          id: `${nextToken.id}-${nextStatus}-${Date.now()}`,
          tone: 'info',
          title: `Status updated to ${nextStatus}`,
          body: 'Your live queue status has been refreshed.',
        });
        void dispatchLocalBrowserNotification({
          eventType: 'queue_updated',
          title: `Token ${nextToken.token_number} — ${nextStatus}`,
          body: 'Your live queue status has been refreshed.',
          tag: `alb-status-${nextToken.id}-${nextStatus}`,
          url: '/track',
        });
      }
      prevSnapshotRef.current = {
        tokenId: nextToken.id,
        status: nextStatus,
        approachingNotified: prev.approachingNotified,
      };
      return;
    }

    // One-time approaching notification when patients_ahead drops to <= 2
    if (
      nextToken.queue_status === 'Waiting' &&
      !prev.approachingNotified &&
      typeof nextToken.patients_ahead === 'number' &&
      nextToken.patients_ahead <= 2
    ) {
      const body = 'Please stay attentive near the waiting area.';
      setToast({
        id: `${nextToken.id}-approaching-${Date.now()}`,
        tone: 'warning',
        title: 'Your turn is approaching.',
        body,
      });
      void dispatchLocalBrowserNotification({
        eventType: 'turn_approaching',
        title: `Token ${nextToken.token_number} — Turn Approaching`,
        body,
        tag: `alb-approaching-${nextToken.id}`,
        url: '/track',
      });
      prevSnapshotRef.current = {
        ...prev,
        approachingNotified: true,
      };
    }
  }, []);

  const loadPrivateSlip = useCallback(
    async (rawCred: string, mode: 'initial' | 'manual' | 'poll' = 'initial') => {
      const cleaned = rawCred.trim();
      if (!cleaned) {
        setErrorKind('empty');
        setErrorMessage('Please enter your token number to continue.');
        return;
      }
      if (mode === 'poll' && inFlightRef.current) return;

      const seq = ++requestSeqRef.current;
      inFlightRef.current = true;
      if (mode === 'initial') {
        setLoading(true);
        setErrorKind(null);
        setErrorMessage(null);
        setPollWarning(null);
        setPublicResult(null);
      } else if (mode === 'manual') {
        setRefreshing(true);
        setPollWarning(null);
      }

      try {
        const data = await apiRequest<PrivateLookupResponse>(
          `/public/track/${encodeURIComponent(cleaned)}`,
        );
        if (seq !== requestSeqRef.current) return;
        setTrackingToken(cleaned);
        setPrivateResult(data);
        setPublicResult(null);
        setLastLookup({ mode: 'private', value: cleaned });
        setLastUpdatedIso(data.token.queue_updated_at || new Date().toISOString());
        setErrorKind(null);
        setErrorMessage(null);
        setPollWarning(null);
        setSavedSlips(getSavedPatientSlips());
        evaluateTransitionNotification(data.token);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        const isNotFound = err instanceof ApiError && err.status === 404;
        if (mode === 'poll') {
          setPollWarning('Live refresh paused due to a connection issue. Retrying automatically…');
        } else {
          setPrivateResult(null);
          if (isNotFound) {
            setErrorKind('not-found');
            setErrorMessage(
              isLocalDemo
                ? 'In local demo mode, QR slips generated on another device are only stored in that browser. Open it on the same device or try a sample slip below.'
                : 'Please check the QR slip link or enter your token number above to try again.',
            );
          } else {
            setErrorKind('network');
            setErrorMessage(
              'Check your internet connection and tap Retry to reconnect to the queue service.',
            );
          }
          setLastLookup({ mode: 'private', value: cleaned });
        }
      } finally {
        if (seq === requestSeqRef.current) {
          inFlightRef.current = false;
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [evaluateTransitionNotification, isLocalDemo],
  );

  const loadPublicStatus = useCallback(
    async (rawTokenNo: string, mode: 'initial' | 'manual' | 'poll' = 'initial') => {
      const cleaned = rawTokenNo.trim().toUpperCase();
      if (!cleaned) {
        setErrorKind('empty');
        setErrorMessage('Please enter your token number to continue.');
        return;
      }
      if (mode === 'poll' && inFlightRef.current) return;

      const seq = ++requestSeqRef.current;
      inFlightRef.current = true;
      if (mode === 'initial') {
        setLoading(true);
        setErrorKind(null);
        setErrorMessage(null);
        setPollWarning(null);
        setPrivateResult(null);
      } else if (mode === 'manual') {
        setRefreshing(true);
        setPollWarning(null);
      }

      try {
        const data = await apiRequest<PublicStatusResponse>(
          `/public/status/${encodeURIComponent(cleaned)}`,
        );
        if (seq !== requestSeqRef.current) return;
        setPublicResult(data.token);
        setPrivateResult(null);
        setLastLookup({ mode: 'public', value: cleaned });
        setLastUpdatedIso(data.token.queue_updated_at || new Date().toISOString());
        setErrorKind(null);
        setErrorMessage(null);
        setPollWarning(null);
        evaluateTransitionNotification(data.token);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        const isNotFound = err instanceof ApiError && err.status === 404;
        if (mode === 'poll') {
          setPollWarning('Live refresh paused due to a connection issue. Retrying automatically…');
        } else {
          setPublicResult(null);
          if (isNotFound) {
            setErrorKind('not-found');
            setErrorMessage(
              isLocalDemo
                ? `No matching token was found in this browser's demo queue. Tokens created on another device aren't shared in local demo mode — try a sample slip below or register here.`
                : `No active or recent record matched "${cleaned}". Double-check the token number and try again.`,
            );
          } else {
            setErrorKind('network');
            setErrorMessage(
              'Check your internet connection and tap Retry to reconnect to the queue service.',
            );
          }
          setLastLookup({ mode: 'public', value: cleaned });
        }
      } finally {
        if (seq === requestSeqRef.current) {
          inFlightRef.current = false;
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [evaluateTransitionNotification, isLocalDemo],
  );

  // Auto-open private slip if navigated from RegisterTokenView or QR link
  useEffect(() => {
    if (initialTrackingToken) {
      loadPrivateSlip(initialTrackingToken, 'initial');
    }
  }, [initialTrackingToken, loadPrivateSlip]);

  const activeToken = privateResult?.token ?? publicResult;
  const activeStatus = activeToken?.queue_status ?? null;
  const shouldTickCountdown = activeStatus === 'Called';

  // Run 1-second local clock ONLY while showing a live Called grace countdown
  useEffect(() => {
    if (!shouldTickCountdown) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [shouldTickCountdown]);

  const isLiveTrackable = Boolean(activeToken && activeStatus && !isTerminalStatus(activeStatus));

  const { connected: sseConnected } = useQueueRealtime({
    enabled: isLiveTrackable,
    departmentId: activeToken?.department_id ?? null,
    onEvent: () => {
      if (privateResult && trackingToken) {
        void loadPrivateSlip(trackingToken, 'poll');
      } else if (publicResult) {
        void loadPublicStatus(publicResult.token_number, 'poll');
      }
    },
  });

  // Single clean polling loop (relaxed when SSE is live) — stops automatically for terminal tokens & unmounts
  useEffect(() => {
    if (!isLiveTrackable) return;

    const timer = setInterval(() => {
      if (privateResult && trackingToken) {
        void loadPrivateSlip(trackingToken, 'poll');
      } else if (publicResult) {
        void loadPublicStatus(publicResult.token_number, 'poll');
      }
    }, sseConnected ? 15000 : POLL_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [
    isLiveTrackable,
    sseConnected,
    privateResult,
    publicResult,
    trackingToken,
    loadPrivateSlip,
    loadPublicStatus,
  ]);

  const handleClear = () => {
    requestSeqRef.current += 1;
    inFlightRef.current = false;
    prevSnapshotRef.current = null;
    setPublicQuery('');
    setTrackingToken('');
    setPrivateResult(null);
    setPublicResult(null);
    setLastLookup(null);
    setLastUpdatedIso(null);
    setErrorKind(null);
    setErrorMessage(null);
    setPollWarning(null);
    setToast(null);
    setDetailsOpen(false);
  };

  const handleManualRefresh = () => {
    if (privateResult && trackingToken) {
      void loadPrivateSlip(trackingToken, 'manual');
    } else if (publicResult) {
      void loadPublicStatus(publicResult.token_number, 'manual');
    }
  };

  const handleRetry = () => {
    if (!lastLookup) return;
    if (lastLookup.mode === 'private') {
      void loadPrivateSlip(lastLookup.value, 'initial');
    } else {
      void loadPublicStatus(lastLookup.value, 'initial');
    }
  };

  const handleQrDetected = useCallback(
    (parsed: ParsedQrTicket) => {
      if (parsed.kind === 'credential') {
        if (typeof window !== 'undefined') {
          window.history.replaceState(
            { view: 'track' },
            '',
            `/track/${encodeURIComponent(parsed.value)}`,
          );
        }
        void loadPrivateSlip(parsed.value, 'initial');
      } else {
        setPublicQuery(parsed.value);
        void loadPublicStatus(parsed.value, 'initial');
      }
    },
    [loadPrivateSlip, loadPublicStatus],
  );

  const handleDownloadTicket = async () => {
    const token = privateResult?.token;
    if (!token) return;
    setDownloadingTicket(true);
    setDownloadTicketError(null);
    try {
      await downloadTicketPng({
        tokenNumber: token.token_number,
        departmentName: token.department_name,
        floorRoom: token.room_label || token.floor_room || 'OPD Counter',
        doctorName: token.doctor_name,
        status: token.queue_status,
        issuedLabel: formatDateOnly(token.issued_at),
        queueHint:
          typeof token.patients_ahead === 'number'
            ? `${token.patients_ahead} ahead`
            : undefined,
        qrContainerEl: qrPlateRef.current,
      });
    } catch {
      setDownloadTicketError('Could not save the PNG ticket. Please try Print Slip or a screenshot.');
    } finally {
      setDownloadingTicket(false);
    }
  };

  const sendMessage = async (text: string) => {
    if (!privateResult || !trackingToken || !text.trim()) return;
    setSendingMsg(true);
    setMsgError(null);
    try {
      await apiRequest(`/public/track/${encodeURIComponent(trackingToken)}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: text.trim() }),
      });
      setMsgText('');
      void loadPrivateSlip(trackingToken, 'manual');
    } catch (err) {
      setMsgError(err instanceof ApiError ? err.message : 'Unable to send message.');
    } finally {
      setSendingMsg(false);
    }
  };

  const statusMeta = activeToken
    ? getTokenStatusMeta(
        activeToken.queue_status,
        activeToken.room_label || activeToken.floor_room,
      )
    : null;
  const waitInfo = activeToken ? formatWaitRange(activeToken) : null;
  const countdown =
    activeToken?.queue_status === 'Called'
      ? formatCountdown(activeToken.grace_expires_at, nowMs)
      : null;
  const mapLocationCode = activeToken
    ? getFindPlaceCodeForToken(activeToken)
    : 'REC-01';
  const isTerminal = activeToken ? isTerminalStatus(activeToken.queue_status) : false;

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#EAF3FF] via-[#F6FAFF] to-[#EEF4FC] text-slate-800">
      {/* Non-intrusive in-app Status Transition Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 w-[min(92vw,360px)] rounded-2xl border bg-white p-4 shadow-[0_16px_40px_rgba(15,43,91,0.18)]"
        >
          <div className="flex items-start gap-3">
            <span
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                toast.tone === 'success'
                  ? 'bg-emerald-50 text-emerald-600'
                  : toast.tone === 'warning'
                    ? 'bg-amber-50 text-amber-600'
                    : toast.tone === 'danger'
                      ? 'bg-rose-50 text-rose-600'
                      : 'bg-sky-50 text-blue-600'
              }`}
            >
              <Bell className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-bold text-[#0F2B5B]">{toast.title}</p>
              <p className="mt-0.5 text-[12px] text-slate-600">{toast.body}</p>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ===================== 2. TRACK TOKEN HERO / HEADER ===================== */}
      <section className="alb-track-hero relative overflow-hidden border-b border-sky-200/60 dark:border-[#2B3B52] bg-gradient-to-br from-[#071D44] via-[#0F2B5B] to-[#0B4DA2] pb-20 pt-12 text-white sm:pt-14">
        {/* Smart hospital interior architectural photograph */}
        {!heroImgFailed && (
          <img
            src={smartHospitalHero}
            alt="Modern smart hospital interior atrium and clean glass corridor"
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="alb-track-hero-img pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-[62%_48%]"
          />
        )}
        {/* Adaptive Light/Dark navy contrast scrim preserving text legibility and architecture visibility */}
        <div
          aria-hidden="true"
          className="alb-track-hero-scrim pointer-events-none absolute inset-0"
        />
        {/* Subtle bottom atmospheric fade so the elevated search card docks naturally */}
        <div
          aria-hidden="true"
          className="alb-track-hero-bottom pointer-events-none absolute inset-x-0 bottom-0 h-20"
        />

        <div className="relative z-10 mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/40 bg-[#071D44]/55 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-cyan-200 backdrop-blur-sm dark:border-[#55D6E8]/35 dark:bg-[#0B1220]/70 dark:text-[#55D6E8]">
                <Activity className="h-3.5 w-3.5 text-cyan-300 dark:text-[#55D6E8]" />
                Live Queue Tracking
              </span>
              <h1 className="mt-3.5 text-[30px] font-extrabold leading-[1.1] tracking-tight text-white [text-wrap:balance] sm:text-[44px]">
                Track Your Token.{' '}
                <span className="text-cyan-300 dark:text-[#55D6E8]">Save Your Time.</span>
              </h1>
              <p className="mt-3 max-w-xl text-[14.5px] leading-relaxed text-sky-50/92 sm:text-[15.5px]">
                Stay updated on your hospital queue, check your current position and know when your turn is approaching — no account required.
              </p>
            </div>

            {/* Clean minimal visual summary card on desktop */}
            <div className="hidden shrink-0 rounded-2xl border border-white/20 bg-[#071D44]/50 p-4 shadow-[0_14px_34px_rgba(7,16,32,0.3)] backdrop-blur-md dark:border-[#2B3B52] dark:bg-[#111C2E]/78 lg:block lg:w-[285px]">
              <div className="flex items-center justify-between text-[11.5px] font-semibold text-cyan-200 dark:text-[#55D6E8]">
                <span>Privacy-First Tracking</span>
                <Lock className="h-3.5 w-3.5" />
              </div>
              <p className="mt-2 text-[12.5px] leading-relaxed text-sky-50/90 dark:text-[#B7C4D8]">
                Token-number lookup shows live queue status only — phone numbers and private messages stay protected behind your QR slip link.
              </p>
              <div className="mt-3 flex items-center gap-2 border-t border-white/12 pt-2.5 text-[11px] font-medium text-cyan-200/95 dark:border-[#2B3B52] dark:text-[#8B9BB2]">
                <RefreshCw className="h-3 w-3 text-cyan-300 dark:text-[#55D6E8]" />
                {sseConnected ? 'Live updates connected' : 'Auto-refreshes every 4s while active'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================== 3. FIND YOUR TOKEN SEARCH CARD ===================== */}
      <section className="relative z-20 mx-auto -mt-10 max-w-[1160px] px-4 sm:-mt-12 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_18px_48px_rgba(15,43,91,0.1)] ring-1 ring-white/80 dark:border-[#2B3B52] dark:bg-[#111C2E] dark:shadow-[0_22px_54px_rgba(4,9,18,0.48)] dark:ring-white/[0.04] sm:p-7">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="shrink-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#1769E0] dark:text-[#55D6E8] mb-1">
                <Hash className="h-3.5 w-3.5" aria-hidden="true" />
                Quick Lookup
              </div>
              <h2 className="text-[22px] font-extrabold tracking-tight text-[#0F2B5B] dark:text-white">
                Find Your Token
              </h2>
              <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600 dark:text-[#9FB0C7]">
                Enter your digital token number or scan your QR slip to check live status.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadPublicStatus(publicQuery, 'initial');
              }}
              className="flex w-full flex-col gap-2.5 sm:flex-row sm:flex-wrap lg:flex-nowrap lg:max-w-[720px]"
            >
              <div className="relative flex-1 min-w-0 sm:min-w-[220px]">
                <label htmlFor="track-token-input" className="sr-only">
                  Enter Your Token Number
                </label>
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-[#7D90AB]"
                  aria-hidden="true"
                />
                <input
                  id="track-token-input"
                  type="text"
                  value={publicQuery}
                  onChange={(e) => {
                    setPublicQuery(e.target.value);
                    if (errorKind === 'empty') {
                      setErrorKind(null);
                      setErrorMessage(null);
                    }
                  }}
                  placeholder="e.g. A-015 or OPD-2026-001"
                  autoComplete="off"
                  className="w-full min-h-[48px] rounded-2xl border border-slate-200 bg-slate-50/75 py-3 pl-10 pr-4 font-mono text-[14.5px] font-semibold uppercase tracking-wide text-[#0F2B5B] placeholder:font-sans placeholder:text-[13.5px] placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 transition-all focus:border-[#1769E0] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#1769E0]/12 dark:border-[#2B3B52] dark:bg-[#0B1629] dark:text-white dark:placeholder:text-[#6E819D] dark:focus:border-[#38BDF8] dark:focus:bg-[#0D1A30] dark:focus:ring-[#38BDF8]/15"
                />
              </div>

              <div className="grid grid-cols-2 sm:flex sm:shrink-0 gap-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="col-span-2 sm:col-span-1 min-h-[48px] inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-gradient-to-r from-[#0F2B5B] to-[#174A91] px-5 py-3 text-[13.5px] font-bold text-white shadow-[0_8px_20px_rgba(15,43,91,0.22)] transition-all hover:from-[#163B7A] hover:to-[#1C5BB3] active:scale-[0.98] disabled:opacity-55 cursor-pointer"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      Checking…
                    </>
                  ) : (
                    <>
                      <Search className="h-4 w-4" />
                      Track My Token
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="min-h-[48px] inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-sky-200 bg-sky-50/90 px-4 py-3 text-[13.5px] font-bold text-[#0F2B5B] transition-colors hover:border-blue-400 hover:bg-sky-100 active:scale-[0.98] dark:border-[#38BDF8]/35 dark:bg-[#0D2144] dark:text-[#7DD3FC] dark:hover:bg-[#14305F] cursor-pointer"
                >
                  <QrCode className="h-4 w-4 text-[#1769E0] dark:text-[#38BDF8]" />
                  Scan QR
                </button>

                <button
                  type="button"
                  onClick={handleClear}
                  className="min-h-[48px] inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[13.5px] font-semibold text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 active:scale-[0.98] dark:border-[#2B3B52] dark:bg-[#16243A] dark:text-[#E2E8F0] dark:hover:bg-[#1C2D45] cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </form>
          </div>

          {/* Saved browser-session slips + clearly labeled Demo Preview tokens */}
          {(savedSlips.length > 0 || demoSlips.length > 0) && (
            <div className="mt-5 flex flex-col gap-3.5 border-t border-slate-100 pt-4 dark:border-[#233248] sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
              {savedSlips.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400 dark:text-[#7D90AB]">
                    Your Recent Slips
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {savedSlips.map((slip) => (
                      <button
                        key={slip.tracking_token}
                        type="button"
                        onClick={() => loadPrivateSlip(slip.tracking_token, 'initial')}
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-all cursor-pointer ${
                          trackingToken === slip.tracking_token && privateResult
                            ? 'border-[#1769E0] bg-[#1769E0] text-white shadow-sm'
                            : 'border-sky-200 bg-sky-50/80 text-[#0F2B5B] hover:border-[#1769E0]/60 dark:border-[#2B3B52] dark:bg-[#16243A] dark:text-[#D5E3F7] dark:hover:border-[#38BDF8]/50'
                        }`}
                      >
                        <Ticket className="h-3.5 w-3.5" />
                        <span className="font-mono font-bold">{slip.token_number}</span>
                        <span className="hidden font-normal opacity-80 sm:inline">
                          {slip.department_name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {demoSlips.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400 dark:text-[#7D90AB]">
                    Try Sample Demo Slips
                  </p>
                  <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
                    {demoSlips.map((slip) => {
                      const isActive =
                        trackingToken === slip.tracking_token && Boolean(privateResult);
                      return (
                        <button
                          key={slip.token_number}
                          type="button"
                          onClick={() => {
                            setPublicQuery(slip.token_number);
                            void loadPrivateSlip(slip.tracking_token, 'initial');
                          }}
                          className={`min-h-[38px] rounded-xl border px-3 py-1.5 font-mono text-[12.5px] font-bold tabular-nums transition-all active:scale-[0.97] cursor-pointer ${
                            isActive
                              ? 'border-[#1769E0] bg-[#1769E0] text-white shadow-sm'
                              : 'border-sky-200/90 bg-sky-50/80 text-[#1251B5] hover:border-[#1769E0] hover:bg-[#1769E0] hover:text-white dark:border-[#2B3B52] dark:bg-[#0D2144] dark:text-[#7DD3FC] dark:hover:border-[#38BDF8] dark:hover:bg-[#1769E0] dark:hover:text-white'
                          }`}
                        >
                          {slip.token_number}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Validation / Not Found / Network Error Card */}
          {errorMessage && (
            <div
              role="alert"
              className={`mt-5 rounded-2xl border p-4 sm:p-5 ${
                errorKind === 'empty'
                  ? 'border-amber-200/90 bg-gradient-to-br from-amber-50 to-amber-50/50 text-amber-950 dark:border-amber-700/40 dark:from-amber-950/35 dark:to-amber-950/20 dark:text-amber-100'
                  : 'border-rose-200/90 bg-gradient-to-br from-rose-50 to-white text-rose-950 dark:border-rose-800/50 dark:from-rose-950/40 dark:to-[#111C2E] dark:text-rose-100'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    errorKind === 'empty'
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                      : 'bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-300'
                  }`}
                >
                  {errorKind === 'network' ? (
                    <WifiOff className="h-4.5 w-4.5" />
                  ) : (
                    <AlertTriangle className="h-4.5 w-4.5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-bold leading-snug">
                    {errorKind === 'empty'
                      ? 'Token Number Required'
                      : errorKind === 'network'
                        ? 'Unable to reach queue service'
                        : 'Token not found'}
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-slate-700 dark:text-[#C4D0E2]">
                    {errorMessage}
                  </p>
                </div>
              </div>

              {errorKind === 'not-found' && (
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:pl-[50px]">
                  {demoSlips[0] && (
                    <button
                      type="button"
                      onClick={() => {
                        const sample =
                          demoSlips.find((s) => s.token_number === 'A-015') ?? demoSlips[0];
                        setPublicQuery(sample.token_number);
                        void loadPrivateSlip(sample.tracking_token, 'initial');
                      }}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#0F2B5B] px-4 py-2 text-[12.5px] font-bold text-white transition-colors hover:bg-[#173d80] cursor-pointer"
                    >
                      <Ticket className="h-3.5 w-3.5" />
                      Try {(demoSlips.find((s) => s.token_number === 'A-015') ?? demoSlips[0]).token_number}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onGoRegister}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[12.5px] font-semibold text-[#0F2B5B] transition-colors hover:bg-slate-50 dark:border-[#2B3B52] dark:bg-[#16243A] dark:text-[#E2E8F0] dark:hover:bg-[#1C2D45] cursor-pointer"
                  >
                    Get a New Token
                  </button>
                </div>
              )}

              {errorKind === 'network' && lastLookup && (
                <div className="mt-4 sm:pl-[50px]">
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="inline-flex min-h-[42px] w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-[12.5px] font-bold text-white hover:bg-rose-700 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ===================== LOADING SKELETON ===================== */}
      {loading && !activeToken && (
        <section className="mx-auto max-w-[1160px] px-4 py-8 sm:px-6 lg:px-8">
          <div className="animate-pulse space-y-5 rounded-3xl border border-sky-100 bg-white p-6 sm:p-8">
            <div className="flex flex-wrap justify-between gap-4">
              <div className="space-y-3">
                <div className="h-4 w-36 rounded bg-sky-100" />
                <div className="h-14 w-48 rounded-xl bg-sky-100" />
              </div>
              <div className="h-10 w-32 rounded-full bg-sky-100" />
            </div>
            <div className="grid grid-cols-2 gap-4 pt-4 sm:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 rounded-2xl bg-slate-100" />
              ))}
            </div>
            <div className="h-20 rounded-2xl bg-slate-100" />
          </div>
        </section>
      )}

      {/* ===================== TOKEN DASHBOARD (SHOWN ONLY AFTER VALID LOOKUP) ===================== */}
      {activeToken && statusMeta && waitInfo && (
        <div className="mx-auto max-w-[1160px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          {/* Silent polling warning banner */}
          {pollWarning && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[12.5px] font-medium text-amber-900">
              <span className="flex items-center gap-2">
                <WifiOff className="h-4 w-4 shrink-0 text-amber-600" />
                {pollWarning}
              </span>
              <button
                type="button"
                onClick={handleManualRefresh}
                className="shrink-0 font-bold text-amber-800 underline"
              >
                Retry now
              </button>
            </div>
          )}

          {/* Prototype Data Clarity Banner */}
          {activeToken.is_demo_data && (
            <div className="flex items-center gap-2 rounded-2xl border border-sky-200/80 bg-white/80 px-4 py-2.5 text-[12px] text-slate-600">
              <Info className="h-4 w-4 shrink-0 text-blue-600" />
              <span>
                <strong className="text-[#0F2B5B]">Demonstration Queue:</strong>{' '}
                Showing live session tokens from the prototype server. Staff status updates appear here automatically.
              </span>
            </div>
          )}

          {/* 4 & 5. TOKEN INFORMATION + LIVE QUEUE POSITION (Responsive Grid) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
            {/* Main Token Card */}
            <div className="overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-[0_12px_36px_rgba(15,43,91,0.07)] lg:col-span-7">
              <div className={`h-2 w-full bg-gradient-to-r ${statusMeta.cardAccentClass}`} />
              <div className="p-6 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                      Token Number
                    </p>
                    <p className="mt-1 font-mono text-[44px] font-extrabold leading-none tracking-tight text-[#0F2B5B] tabular-nums sm:text-[54px]">
                      {activeToken.token_number}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-extrabold tracking-wide ${statusMeta.badgeClass}`}
                      >
                        <span className={`h-2 w-2 rounded-full ${statusMeta.dotClass}`} />
                        {statusMeta.shortLabel}
                      </span>
                      {(activeToken.priority === 'Emergency' ||
                        (activeToken.priority_category && activeToken.priority_category !== 'standard')) && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-bold ${
                            activeToken.priority_category === 'emergency' || activeToken.priority === 'Emergency'
                              ? 'border-rose-200 bg-rose-50 text-rose-700'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          <Siren className="h-3 w-3" />
                          {activeToken.priority_label || 'Priority Queue'}
                        </span>
                      )}
                      {activeToken.queue_status !== 'Waiting' &&
                        activeToken.queue_status !== 'Cancelled' &&
                        activeToken.queue_status !== 'Completed' && (
                          <span className="text-[12px] font-semibold text-slate-500">
                            ({activeToken.queue_status})
                          </span>
                        )}
                    </div>
                  </div>

                  {/* Manual Refresh Status Button */}
                  <button
                    type="button"
                    onClick={handleManualRefresh}
                    disabled={refreshing}
                    className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50/70 px-4 py-2 text-[12px] font-bold text-[#0F2B5B] transition-colors hover:border-blue-300 hover:bg-sky-100 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 text-blue-600 ${refreshing ? 'animate-spin' : ''}`}
                    />
                    {refreshing ? 'Refreshing…' : 'Refresh Status'}
                  </button>
                </div>

                {/* Status Headline Banner */}
                <div
                  className={`mt-5 rounded-2xl border p-4 ${statusMeta.bannerClass}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[14px] font-bold">{statusMeta.headline}</p>
                      <p className="mt-0.5 text-[12.5px] opacity-90">
                        {statusMeta.message}
                      </p>
                    </div>
                    {countdown && activeToken.queue_status === 'Called' && (
                      <div className="rounded-xl bg-white/85 px-3.5 py-2 text-right shadow-sm">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-amber-800">
                          Arrival Window
                        </p>
                        <p className="font-mono text-[22px] font-extrabold leading-tight text-amber-700 tabular-nums">
                          {countdown}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Key Token Metadata Grid */}
                <div className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-blue-600">
                      <Building2 className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Department
                      </p>
                      <p className="text-[14px] font-bold text-[#0F2B5B]">
                        {activeToken.department_name}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-blue-600">
                      <MapPin className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Room / Location
                      </p>
                      <p className="text-[14px] font-bold text-[#0F2B5B]">
                        {activeToken.room_label || activeToken.floor_room || 'Assigned at desk'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-blue-600">
                      <Stethoscope className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Doctor
                      </p>
                      <p className="text-[14px] font-bold text-[#0F2B5B]">
                        {activeToken.doctor_name || 'Assigned at consultation'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-blue-600">
                      <Calendar className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Registered
                      </p>
                      <p className="text-[13.5px] font-bold text-[#0F2B5B]">
                        {formatDateOnly(activeToken.issued_at)} ·{' '}
                        {formatTime(activeToken.issued_at)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Digital Ticket QR Plate */}
                {privateResult && trackingToken ? (
                  <div className="mt-5 flex flex-col sm:flex-row items-center gap-4 rounded-2xl border border-sky-100 bg-sky-50/60 p-4">
                    <div
                      ref={qrPlateRef}
                      className="alb-qr-plate shrink-0 rounded-xl border border-slate-200 bg-white p-2.5 text-center shadow-xs"
                    >
                      <QRCodeSVG
                        value={buildTrackingUrl(trackingToken)}
                        size={96}
                        fgColor="#0B1428"
                        bgColor="#FFFFFF"
                        level="M"
                      />
                      <p className="mt-1 font-mono text-[11px] font-bold text-[#0F2B5B] tracking-tight">
                        {activeToken.token_number}
                      </p>
                    </div>
                    <div className="min-w-0 flex-1 text-center sm:text-left">
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600">
                        Digital Queue Ticket QR
                      </p>
                      <p className="mt-1 text-[13px] text-slate-600 leading-relaxed">
                        Save or show this QR at the desk. It contains only a secure tracking link — never personal patient details.
                      </p>
                      <div className="mt-3 flex flex-wrap justify-center sm:justify-start gap-2">
                        <button
                          type="button"
                          disabled={downloadingTicket}
                          onClick={() => void handleDownloadTicket()}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0F2B5B] px-3.5 py-2 text-[12px] font-bold text-white hover:bg-[#173d80] disabled:opacity-60 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {downloadingTicket ? 'Saving…' : 'Download Ticket'}
                        </button>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-[12px] font-bold text-[#0F2B5B] hover:bg-sky-50 cursor-pointer"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Print Slip
                        </button>
                      </div>
                      {downloadTicketError && (
                        <p role="alert" className="mt-2.5 text-[11.5px] font-medium text-amber-800 dark:text-amber-300">
                          {downloadTicketError}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-3 text-[12px] text-slate-600">
                    <span className="flex items-center gap-2">
                      <Lock className="h-4 w-4 shrink-0 text-blue-600" />
                      Public lookup hides personal details &amp; private QR links. Scan your issued slip QR to view full ticket options.
                    </span>
                    <button
                      type="button"
                      onClick={() => setScannerOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-[11.5px] font-bold text-[#0F2B5B] hover:bg-sky-50 cursor-pointer"
                    >
                      <QrCode className="h-3.5 w-3.5 text-blue-600" />
                      Scan Private QR
                    </button>
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-[11.5px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    Last Updated:{' '}
                    <strong className="font-mono font-semibold text-slate-700">
                      {formatTimeWithSeconds(lastUpdatedIso || activeToken.queue_updated_at)}
                    </strong>
                  </span>
                  <span className="font-medium text-slate-400">
                    {isTerminal
                      ? 'Auto-refresh stopped (closed token)'
                      : sseConnected
                        ? 'Live updates connected'
                        : 'Auto-refreshing every 4 seconds'}
                  </span>
                </div>
              </div>
            </div>

            {/* 5 & 6. Live Queue Position & Estimated Waiting Time Card */}
            <div className="flex flex-col justify-between gap-4 rounded-3xl border border-sky-100 bg-gradient-to-br from-[#0F2B5B] via-[#103A7A] to-[#0B53A8] p-6 text-white shadow-[0_12px_36px_rgba(15,43,91,0.16)] sm:p-7 lg:col-span-5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-cyan-200">
                  Live Queue Position
                </p>

                <div className="mt-4 grid grid-cols-2 gap-3.5">
                  <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-100/80">
                      Currently Serving
                    </p>
                    <p className="mt-1.5 font-mono text-[28px] font-extrabold leading-none text-cyan-300 tabular-nums">
                      {activeToken.currently_serving ?? 'None'}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-100/80">
                      Your Token
                    </p>
                    <p className="mt-1.5 font-mono text-[28px] font-extrabold leading-none text-white tabular-nums">
                      {activeToken.token_number}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-100/80">
                      Patients Ahead
                    </p>
                    <p className="mt-1.5 font-mono text-[32px] font-extrabold leading-none text-white tabular-nums">
                      {activeToken.queue_status === 'Cancelled' ||
                      activeToken.queue_status === 'No Show' ||
                      activeToken.queue_status === 'Completed'
                        ? '—'
                        : typeof activeToken.patients_ahead === 'number'
                          ? activeToken.patients_ahead
                          : '—'}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-100/80">
                      Active Queue
                    </p>
                    <p className="mt-1.5 font-mono text-[32px] font-extrabold leading-none text-white tabular-nums">
                      {typeof activeToken.total_active_in_dept === 'number'
                        ? activeToken.total_active_in_dept
                        : '—'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Estimated Waiting Time Box */}
              <div className="rounded-2xl border border-cyan-300/30 bg-white/12 p-4 backdrop-blur-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-200">
                    Estimated Waiting Time
                  </p>
                  <Clock className="h-4 w-4 text-cyan-300" />
                </div>
                <p className="mt-1.5 text-[24px] font-extrabold leading-tight text-white">
                  {waitInfo.headline}
                </p>
                <p className="mt-1 text-[12px] text-sky-100/90">
                  {waitInfo.detail}
                </p>
                <p className="mt-2.5 border-t border-white/15 pt-2 text-[10.5px] leading-snug text-sky-100/75">
                  Waiting times are approximate and may change depending on hospital operations.
                </p>
              </div>
            </div>
          </div>

          {/* 6. LIVE QUEUE PROGRESS TRACKER */}
          <section className="rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_8px_28px_rgba(15,43,91,0.05)] sm:p-7">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600">
                  Step-by-Step Status
                </p>
                <h2 className="mt-0.5 text-[20px] font-extrabold text-[#0F2B5B]">
                  Live Queue Progress
                </h2>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-bold ${statusMeta.badgeClass}`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {statusMeta.shortLabel}
              </span>
            </div>

            <QueueProgressTracker
              status={activeToken.queue_status}
              issuedAt={activeToken.issued_at}
              calledAt={activeToken.called_at}
              completedAt={activeToken.completed_at}
            />
            {activeToken.eta_breakdown && (
              <div className="mt-5">
                <SmartEtaCard eta={activeToken.eta_breakdown} />
              </div>
            )}
          </section>

          {/* 7. CURRENT DEPARTMENT QUEUE + PRIVACY / PRIVATE CHAT */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Department Queue Information */}
            <div className="rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_8px_28px_rgba(15,43,91,0.05)] lg:col-span-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-blue-600">
                    <Users className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600">
                      Department Queue
                    </p>
                    <h2 className="text-[19px] font-extrabold text-[#0F2B5B]">
                      {activeToken.department_name}
                    </h2>
                  </div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-sky-50/70 p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">Now Serving</p>
                  <p className="mt-1 font-mono text-[20px] font-extrabold text-[#0F2B5B]">
                    {activeToken.currently_serving ?? 'Ready'}
                  </p>
                </div>
                <div className="rounded-2xl bg-sky-50/70 p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">Active Queue</p>
                  <p className="mt-1 font-mono text-[20px] font-extrabold text-[#0F2B5B]">
                    {typeof activeToken.total_active_in_dept === 'number'
                      ? activeToken.total_active_in_dept
                      : '—'}
                  </p>
                </div>
                <div className="col-span-2 rounded-2xl bg-sky-50/70 p-3.5 sm:col-span-1">
                  <p className="text-[11px] font-semibold text-slate-500">Your Position</p>
                  <p className="mt-1 font-mono text-[20px] font-extrabold text-blue-700">
                    {activeToken.queue_position === 0
                      ? 'Called'
                      : typeof activeToken.queue_position === 'number'
                        ? `#${activeToken.queue_position}`
                        : '—'}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-slate-50/70 p-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Department Location
                  </p>
                  <p className="mt-0.5 text-[13.5px] font-bold text-[#0F2B5B]">
                    {activeToken.floor_room || 'Ask at Main Reception'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateToLocation(mapLocationCode)}
                  className="inline-flex items-center gap-2 rounded-full bg-[#1677F2] px-4 py-2 text-[12.5px] font-bold text-white shadow-sm transition-colors hover:bg-[#0F5CC4]"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Find Department Location
                </button>
              </div>
            </div>

            {/* Right Card: Private Slip Messaging OR Privacy-Protected Status Notice */}
            <div className="flex flex-col rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_8px_28px_rgba(15,43,91,0.05)] lg:col-span-6">
              {privateResult ? (
                <>
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2 text-[15px] font-bold text-[#0F2B5B]">
                      <MessageSquare className="h-4 w-4 text-blue-600" />
                      Queue Messages (Private Slip)
                    </div>
                    <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[10.5px] font-semibold text-blue-700">
                      Simulated Demo
                    </span>
                  </div>

                  <div className="mt-3 max-h-56 flex-1 space-y-2.5 overflow-y-auto overscroll-contain pr-1">
                    {privateResult.messages.map((m) => {
                      const isPatient = m.sender_role === 'Patient';
                      return (
                        <div
                          key={m.id}
                          className={`rounded-xl border p-3 text-[12.5px] ${
                            isPatient
                              ? 'ml-6 border-blue-200 bg-sky-50'
                              : 'mr-4 border-slate-200 bg-slate-50'
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <span className="font-bold text-[#0F2B5B]">
                              {m.sender_name}
                            </span>
                            <span className="font-mono text-[10.5px] text-slate-400">
                              {formatTime(m.created_at)}
                            </span>
                          </div>
                          <p className="leading-relaxed text-slate-700">{m.body}</p>
                        </div>
                      );
                    })}
                    {privateResult.messages.length === 0 && (
                      <p className="py-8 text-center text-[12.5px] text-slate-400">
                        No messages yet. Let staff know when you are on your way.
                      </p>
                    )}
                  </div>

                  {msgError && (
                    <p className="mt-2 text-[12px] font-medium text-rose-600">
                      {msgError}
                    </p>
                  )}

                  {!isTerminal && (
                    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          'Yes, I am on my way.',
                          'Need 2 extra minutes near lift.',
                        ].map((quick) => (
                          <button
                            key={quick}
                            type="button"
                            disabled={sendingMsg}
                            onClick={() => void sendMessage(quick)}
                            className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-sky-100"
                          >
                            {quick}
                          </button>
                        ))}
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void sendMessage(msgText);
                        }}
                        className="flex gap-2"
                      >
                        <input
                          type="text"
                          maxLength={280}
                          value={msgText}
                          onChange={(e) => setMsgText(e.target.value)}
                          placeholder="Write a message to staff…"
                          className="min-w-0 flex-1 rounded-xl border border-sky-200 px-3 py-2 text-[12.5px] focus:border-blue-500 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={sendingMsg || !msgText.trim()}
                          aria-label="Send message"
                          className="shrink-0 rounded-xl bg-[#0F2B5B] px-3.5 py-2 text-white transition-colors hover:bg-[#173d80] disabled:opacity-50"
                        >
                          <Send className="h-4 w-4" />
                        </button>
                      </form>
                      <p className="text-[10.5px] text-slate-400">
                        In-app demo messaging only — SMS and WhatsApp alerts are not connected.
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-blue-600">
                    <Lock className="h-6 w-6" />
                  </div>
                  <h3 className="mt-3 text-[16px] font-bold text-[#0F2B5B]">
                    Privacy-Protected Lookup
                  </h3>
                  <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-slate-500">
                    Public token-number lookup hides phone numbers, personal details, event logs, and private staff messages. Open the private QR link issued at registration to view full slip history.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 7b. Live Browser & Push Notification Preferences */}
          <div className="print:hidden">
            <NotificationPreferencesPanel
              trackingToken={privateResult ? trackingToken : null}
              tokenNumber={activeToken.token_number}
              compact
            />
          </div>

          {/* 8. COLLAPSIBLE TOKEN DETAILS (+ Private History when unlocked) */}
          <section
            ref={detailsRef}
            className="overflow-hidden rounded-3xl border border-sky-100 bg-white shadow-[0_8px_28px_rgba(15,43,91,0.05)]"
          >
            <button
              type="button"
              onClick={() => setDetailsOpen((o) => !o)}
              aria-expanded={detailsOpen}
              className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-sky-50/40"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-blue-600">
                  <Hash className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-[16.5px] font-extrabold text-[#0F2B5B]">
                    Token Details & Registration Information
                  </h2>
                  <p className="text-[12px] text-slate-500">
                    Non-sensitive registration reference, room, and status summary
                  </p>
                </div>
              </div>
              {detailsOpen ? (
                <ChevronUp className="h-5 w-5 shrink-0 text-slate-400" />
              ) : (
                <ChevronDown className="h-5 w-5 shrink-0 text-slate-400" />
              )}
            </button>

            {detailsOpen && (
              <div className="border-t border-sky-100 px-6 py-5">
                <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Token Number
                    </dt>
                    <dd className="mt-1 font-mono text-[14.5px] font-bold text-[#0F2B5B]">
                      {activeToken.token_number}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Token Status
                    </dt>
                    <dd className={`mt-1 text-[14px] font-bold ${statusTextClass(activeToken.queue_status)}`}>
                      {activeToken.queue_status}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Department
                    </dt>
                    <dd className="mt-1 text-[14px] font-semibold text-slate-800">
                      {activeToken.department_name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Doctor
                    </dt>
                    <dd className="mt-1 text-[14px] font-semibold text-slate-800">
                      {activeToken.doctor_name || 'Not assigned yet'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Room Number
                    </dt>
                    <dd className="mt-1 text-[14px] font-semibold text-slate-800">
                      {activeToken.room_label || activeToken.floor_room || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Registration Date
                    </dt>
                    <dd className="mt-1 text-[14px] font-semibold text-slate-800">
                      {formatDateOnly(activeToken.issued_at)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Registration Time
                    </dt>
                    <dd className="mt-1 text-[14px] font-semibold text-slate-800">
                      {formatTime(activeToken.issued_at)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Visit Reference
                    </dt>
                    <dd className="mt-1 font-mono text-[14px] font-semibold text-slate-800">
                      {privateResult && activeToken.patient_reference
                        ? activeToken.patient_reference
                        : 'Protected (QR slip only)'}
                    </dd>
                  </div>
                </dl>

                {privateResult && privateResult.history.length > 0 && (
                  <div className="mt-6 border-t border-slate-100 pt-5">
                    <h3 className="mb-3 text-[13.5px] font-bold text-[#0F2B5B]">
                      Private Status Timeline
                    </h3>
                    <div className="divide-y divide-slate-100">
                      {privateResult.history.map((h) => (
                        <div
                          key={h.id}
                          className="flex flex-col justify-between gap-1 py-2.5 text-[12.5px] sm:flex-row sm:items-center"
                        >
                          <div>
                            <span className={`font-bold ${statusTextClass(h.new_status)}`}>
                              {h.previous_status
                                ? `${h.previous_status} → ${h.new_status}`
                                : h.new_status}
                            </span>
                            <span className="text-slate-500">
                              {h.note ? ` · ${h.note}` : ''} · {h.changed_by_name}
                            </span>
                          </div>
                          <span className="font-mono text-[11.5px] text-slate-400">
                            {formatTime(h.changed_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 9. HELPFUL ACTIONS */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-white/90 px-5 py-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0F2B5B] px-4 py-2 text-[12.5px] font-bold text-white transition-colors hover:bg-[#173d80] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh Status
              </button>
              <button
                type="button"
                onClick={() => {
                  setDetailsOpen(true);
                  detailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-white px-4 py-2 text-[12.5px] font-semibold text-[#0F2B5B] hover:bg-sky-50"
              >
                View Token Details
              </button>
              <button
                type="button"
                onClick={() => onNavigateToLocation(mapLocationCode)}
                className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-4 py-2 text-[12.5px] font-semibold text-blue-700 hover:bg-sky-100"
              >
                <Navigation className="h-3.5 w-3.5" />
                Find Department Location
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate?.('home')}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Home
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="rounded-full px-3.5 py-2 text-[12.5px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              >
                Clear Search
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Subtle empty prompt when nothing searched yet (keeps page balanced without clutter) */}
      {!activeToken && !loading && !errorMessage && (
        <section className="mx-auto max-w-[1160px] px-4 py-8 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-dashed border-sky-200 bg-white/75 p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-blue-600">
              <Ticket className="h-6 w-6" />
            </div>
            <h2 className="mt-3 text-[18px] font-bold text-[#0F2B5B]">
              Ready to track your live turn
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-slate-600">
              Enter your token number above to view live queue status, or register for a new digital OPD token.
            </p>
            <button
              type="button"
              onClick={onGoRegister}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#1677F2] px-5 py-2.5 text-[13px] font-bold text-white shadow-sm transition-colors hover:bg-[#0F5CC4]"
            >
              Get My Token
            </button>
          </div>
        </section>
      )}

      {/* ===================== 10. EMERGENCY ASSISTANCE ===================== */}
      <section className="mx-auto max-w-[1160px] px-4 pb-12 pt-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-5 rounded-3xl border border-rose-200/80 bg-gradient-to-r from-[#FFF1F3] via-white to-[#FFF5F6] p-6 shadow-[0_10px_28px_rgba(225,29,72,0.08)] sm:flex-row sm:items-center sm:p-7">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-600 text-white shadow-md shadow-rose-500/25">
              <Siren className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-rose-600">
                24/7 Urgent Care
              </p>
              <h2 className="mt-1 text-[21px] font-extrabold text-[#0F2B5B]">
                Need Emergency Assistance?
              </h2>
              <p className="mt-1 max-w-xl text-[13.5px] text-slate-600">
                Do not wait in the regular OPD queue during severe chest pain, breathing trouble, or trauma. Contact emergency services right away.
              </p>
            </div>
          </div>

          <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-auto sm:flex-row">
            <button
              type="button"
              onClick={() => onNavigateToLocation('EMG-01')}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-rose-200 bg-white px-5 py-2.5 text-[13px] font-bold text-rose-700 transition-colors hover:bg-rose-50"
            >
              <MapPin className="h-4 w-4" />
              Route to ER
            </button>
            <button
              type="button"
              onClick={() => setShowCallModal(true)}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-rose-600 px-6 py-2.5 text-[13px] font-bold text-white shadow-[0_8px_20px_rgba(225,29,72,0.28)] transition-colors hover:bg-rose-700"
            >
              <PhoneCall className="h-4 w-4" />
              Call 112
            </button>
          </div>
        </div>
      </section>

      {/* ===================== 11. FOOTER ===================== */}
      <footer className="bg-[#06183A] py-10 text-slate-300">
        <div className="mx-auto flex max-w-[1160px] flex-col justify-between gap-8 px-4 sm:px-6 md:flex-row lg:px-8">
          <div className="max-w-sm">
            <div className="flex items-center gap-2 text-white">
              <Activity className="h-5 w-5 text-cyan-400" />
              <span className="text-[16px] font-bold">API Line Breaker</span>
            </div>
            <p className="mt-2.5 text-[12.5px] leading-relaxed text-slate-400">
              Smart Hospital Queue Management and privacy-first live token tracking prototype. Queue times are approximate and based on demonstration session data.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 text-[12.5px] sm:grid-cols-3">
            <div>
              <p className="font-bold text-white">Navigation</p>
              <ul className="mt-2.5 space-y-2 text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('home')}
                    className="hover:text-white"
                  >
                    Home
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('find-place')}
                    className="hover:text-white"
                  >
                    Find Place
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('register')}
                    className="hover:text-white"
                  >
                    Get a Token
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <p className="font-bold text-white">Support</p>
              <ul className="mt-2.5 space-y-2 text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('emergency')}
                    className="hover:text-white"
                  >
                    Emergency
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('about')}
                    className="hover:text-white"
                  >
                    About
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('login')}
                    className="hover:text-white"
                  >
                    Staff Sign In
                  </button>
                </li>
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <p className="font-bold text-white">Privacy Notice</p>
              <p className="mt-2.5 text-[12px] leading-relaxed text-slate-400">
                Public lookups never expose full phone numbers or private records.
              </p>
            </div>
          </div>
        </div>
        <div className="mx-auto mt-8 max-w-[1160px] border-t border-white/10 px-4 pt-5 text-center text-[11.5px] text-slate-400 sm:px-6 lg:px-8">
          © {new Date().getFullYear()} API Line Breaker · Smart Hospital Prototype
        </div>
      </footer>

      {/* Call 112 Confirmation Modal */}
      {showCallModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="track-call-112-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCallModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <button
                type="button"
                onClick={() => setShowCallModal(false)}
                aria-label="Close confirmation"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <h3
              id="track-call-112-title"
              className="mt-4 text-[18px] font-bold text-[#0F2B5B]"
            >
              Call Emergency Services (112)?
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">
              This will open your device phone dialer for national emergency helpline{' '}
              <strong>112</strong>. Continue only if you need urgent medical help.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowCallModal(false)}
                className="rounded-full border border-slate-200 px-4 py-2 text-[12.5px] font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <a
                href="tel:112"
                onClick={() => setShowCallModal(false)}
                className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-5 py-2 text-[12.5px] font-bold text-white hover:bg-rose-700"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                Dial 112 Now
              </a>
            </div>
          </div>
        </div>
      )}

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleQrDetected}
      />
    </div>
  );
}
