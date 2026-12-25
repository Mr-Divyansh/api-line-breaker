import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Accessibility,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  CheckCircle2,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Footprints,
  Loader2,
  LocateFixed,
  MapPin,
  MoveUp,
  Navigation,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { HospitalFloorCanvas } from './map/HospitalFloorCanvas';
import {
  getCategoryStyle,
  getStepDirectionKind,
  type StepDirectionKind,
} from './map/hospitalMapUtils';
import type {
  HospitalFloor,
  HospitalLocation,
  LocationCategory,
  NavigationRouteResult,
} from '../types';

interface LocationsResponse {
  floors: HospitalFloor[];
  locations: HospitalLocation[];
  edges: {
    from_code: string;
    to_code: string;
    weight: number;
    is_vertical?: boolean;
    corridor_label?: string;
  }[];
  demo_map?: boolean;
}

interface FindPlaceViewProps {
  initialFromCode?: string | null;
  initialToCode?: string | null;
}

const CATEGORIES: ('All' | LocationCategory)[] = [
  'All',
  'Department',
  'Diagnostics',
  'Emergency',
  'Amenity',
  'Transit',
  'Entrance',
  'Ward',
];

const QUICK_STARTS = [
  { code: 'ENT-01', label: 'Main Entrance' },
  { code: 'REC-01', label: 'Reception' },
  { code: 'LFT-01', label: 'Main Lift' },
  { code: 'EMG-01', label: 'Emergency Bay' },
];

type GeoState = 'idle' | 'loading' | 'granted' | 'denied' | 'unavailable';

function StepDirectionIcon({ kind, active }: { kind: StepDirectionKind; active: boolean }) {
  const cls = active ? 'w-4 h-4 text-white' : 'w-4 h-4 text-[#102B56]';
  switch (kind) {
    case 'start':
      return <LocateFixed className={cls} strokeWidth={2.2} />;
    case 'arrive':
      return <Flag className={cls} strokeWidth={2.2} />;
    case 'left':
      return <CornerUpLeft className={cls} strokeWidth={2.2} />;
    case 'right':
      return <CornerUpRight className={cls} strokeWidth={2.2} />;
    case 'lift-up':
    case 'stairs-up':
      return <ArrowUp className={cls} strokeWidth={2.3} />;
    case 'lift-down':
    case 'stairs-down':
      return <ArrowDown className={cls} strokeWidth={2.3} />;
    default:
      return <MoveUp className={cls} strokeWidth={2.2} />;
  }
}

export function FindPlaceView({ initialFromCode, initialToCode }: FindPlaceViewProps) {
  const [floors, setFloors] = useState<HospitalFloor[]>([]);
  const [locations, setLocations] = useState<HospitalLocation[]>([]);
  const [edges, setEdges] = useState<LocationsResponse['edges']>([]);
  const [activeFloor, setActiveFloor] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<'All' | LocationCategory>('All');
  const [fromCode, setFromCode] = useState<string>(initialFromCode || 'ENT-01');
  const [toCode, setToCode] = useState<string>(initialToCode || 'RAD-02');
  const [navigationActive, setNavigationActive] = useState(true);
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [route, setRoute] = useState<NavigationRouteResult | null>(null);
  const [routeVersion, setRouteVersion] = useState(0);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [selectedPopupCode, setSelectedPopupCode] = useState<string | null>(null);

  // Get Location state (never fabricates live indoor GPS)
  const [geoState, setGeoState] = useState<GeoState>('idle');
  const geoSupported = typeof navigator !== 'undefined' && 'geolocation' in navigator;

  // Voice navigation state
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const [voiceActive, setVoiceActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [speechSupported] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window,
  );
  const stepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    apiRequest<LocationsResponse>('/navigation/locations')
      .then((res) => {
        setFloors(res.floors);
        setLocations(res.locations);
        setEdges(res.edges);
      })
      .catch(() => {});
  }, []);

  const fetchRoute = useCallback(async (from: string, to: string, stepFree: boolean) => {
    setRouteError(null);
    try {
      const qs = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${
        stepFree ? '&accessible=true' : ''
      }`;
      const res = await apiRequest<NavigationRouteResult>(`/navigation/route?${qs}`);
      setRoute(res);
      setRouteVersion((v) => v + 1);
      setActiveFloor(res.from.floor_number);
      setCurrentStepIdx(0);
      setNavigationActive(true);
    } catch (err) {
      setRoute(null);
      setRouteError(err instanceof ApiError ? err.message : 'Unable to compute indoor route.');
    }
  }, []);

  useEffect(() => {
    if (initialFromCode) {
      setFromCode(initialFromCode);
      setNavigationActive(true);
    }
    if (initialToCode) {
      setToCode(initialToCode);
      setNavigationActive(true);
    }
  }, [initialFromCode, initialToCode]);

  useEffect(() => {
    if (navigationActive && fromCode && toCode && locations.length > 0) {
      fetchRoute(fromCode, toCode, accessibleOnly);
    }
  }, [navigationActive, fromCode, toCode, accessibleOnly, locations.length, fetchRoute]);

  const stopVoice = useCallback(() => {
    if (stepTimerRef.current) {
      clearTimeout(stepTimerRef.current);
      stepTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setVoiceActive(false);
  }, []);

  useEffect(() => {
    return () => {
      if (stepTimerRef.current) clearTimeout(stepTimerRef.current);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakStep = useCallback(
    (stepIdx: number, autoAdvance: boolean) => {
      if (!route || !route.steps[stepIdx]) return;
      const step = route.steps[stepIdx];
      setCurrentStepIdx(stepIdx);
      setActiveFloor(step.floor_number);

      if (!speechSupported || muted) {
        if (autoAdvance && stepIdx < route.steps.length - 1) {
          stepTimerRef.current = setTimeout(() => speakStep(stepIdx + 1, true), 3400);
        } else if (autoAdvance) {
          setVoiceActive(false);
        }
        return;
      }

      window.speechSynthesis.cancel();
      const text = lang === 'hi' ? step.instruction_hi : step.instruction_en;
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang === 'hi' ? 'hi-IN' : 'en-US';
      utter.rate = 0.95;
      utter.onend = () => {
        if (autoAdvance && stepIdx < route.steps.length - 1) {
          stepTimerRef.current = setTimeout(() => speakStep(stepIdx + 1, true), 650);
        } else if (autoAdvance) {
          setVoiceActive(false);
        }
      };
      utter.onerror = () => {
        setVoiceActive(false);
      };
      window.speechSynthesis.speak(utter);
    },
    [route, speechSupported, muted, lang],
  );

  const handleStartVoice = () => {
    if (!route || route.steps.length === 0) return;
    setVoiceActive(true);
    speakStep(0, true);
  };

  const handleStopAndResetNavigation = () => {
    stopVoice();
    setRoute(null);
    setNavigationActive(false);
    setSelectedPopupCode(null);
    setCurrentStepIdx(0);
    setRouteError(null);
  };

  const handleSetDestination = (code: string) => {
    stopVoice();
    setToCode(code);
    setNavigationActive(true);
  };

  const handleSetStart = (code: string) => {
    stopVoice();
    setFromCode(code);
    setNavigationActive(true);
  };

  const handleGeoCheck = () => {
    if (!geoSupported) {
      setGeoState('unavailable');
      return;
    }
    setGeoState('loading');
    navigator.geolocation.getCurrentPosition(
      () => setGeoState('granted'),
      (err) => setGeoState(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { timeout: 6000 },
    );
  };

  const filteredLocations = locations.filter((loc) => {
    if (category !== 'All' && loc.category !== category) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        loc.name.toLowerCase().includes(q) ||
        loc.code.toLowerCase().includes(q) ||
        loc.description.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const startLocation = locations.find((l) => l.code === fromCode) ?? null;
  const activeStep = route?.steps[currentStepIdx] ?? null;
  const nextStep = route && currentStepIdx + 1 < route.steps.length ? route.steps[currentStepIdx + 1] : null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      {/* Clean Editorial Page Title */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] font-medium tracking-[0.04em] text-[#1D4ED8] mb-1.5">
            Indoor Wayfinding &middot; Sample Hospital Map
          </p>
          <h1 className="font-display text-2xl sm:text-3xl lg:text-[34px] font-bold text-[#0B1428] tracking-[-0.025em] leading-tight">
            Find a Place Inside the Hospital
          </h1>
          <p className="mt-1.5 text-sm sm:text-[15px] text-[#475569] max-w-2xl leading-relaxed">
            Choose where you are and where you need to go for step-by-step multi-floor directions with optional English &amp; Hindi voice guidance.
          </p>
        </div>
      </div>

      {/* Compact Starting Point Toolbar */}
      <div className="bg-white border border-slate-200/85 rounded-2xl p-4 sm:px-5 sm:py-4 shadow-[0_4px_16px_rgba(7,16,32,0.04)] space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
              <LocateFixed className="w-4.5 h-4.5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-[#0B1428] leading-snug">
                Choose your starting landmark
              </h2>
              <p className="text-xs text-[#64748B] truncate sm:whitespace-normal">
                Phone GPS cannot pinpoint indoor rooms — select your nearest entrance or sign below.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {startLocation && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {startLocation.name} &middot; {startLocation.floor_label}
              </span>
            )}
            {geoSupported ? (
              <button
                type="button"
                onClick={handleGeoCheck}
                disabled={geoState === 'loading'}
                className="alb-btn-press inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0A2558] rounded-full hover:bg-[#0D3275] disabled:opacity-70 transition-colors cursor-pointer"
              >
                {geoState === 'loading' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LocateFixed className="w-3.5 h-3.5 text-[#93C5FD]" />
                )}
                {geoState === 'loading' ? 'Checking...' : 'Check Location'}
              </button>
            ) : (
              <span className="text-xs text-[#64748B] bg-slate-100 px-3 py-1.5 rounded-full">
                GPS unavailable
              </span>
            )}
          </div>
        </div>

        {/* Location Permission Feedback */}
        {geoState === 'granted' && (
          <div className="px-3.5 py-2.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-[#1E3A8A]">
            <strong>Location access allowed.</strong> Confirm your exact floor or nearest landmark below to start accurate indoor routing.
          </div>
        )}
        {geoState === 'denied' && (
          <div className="px-3.5 py-2.5 rounded-xl bg-[#FFF7ED] border border-[#FED7AA] text-xs text-[#9A3412]">
            Location permission declined. Simply pick your nearest entrance or landmark below.
          </div>
        )}
        {geoState === 'unavailable' && (
          <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-[#475569]">
            Unable to read device location right now. Pick your starting landmark below.
          </div>
        )}

        {/* Quick Start Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
          <span className="text-[11px] font-medium text-[#64748B] mr-1">
            Quick start:
          </span>
          {QUICK_STARTS.map((qs) => {
            const active = fromCode === qs.code;
            return (
              <button
                key={qs.code}
                type="button"
                onClick={() => handleSetStart(qs.code)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0A2558] text-white border-[#0A2558]'
                    : 'bg-white text-[#334155] border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                {qs.label}
                <span className="font-mono text-[10px] opacity-65 ml-1">{qs.code}</span>
              </button>
            );
          })}
        </div>
      </div>

      {routeError && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-[#F52235]/30 bg-[#FEF2F2] text-sm text-[#F52235] font-medium"
        >
          {routeError}
        </div>
      )}

      {/* Main Navigation Stage: Google-Maps-Style Directions Card + Interactive Floor Map */}
      <div className="grid xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: Clean Directions & Voice Guidance Panel */}
        <aside className="xl:col-span-4 bg-white border border-slate-200/85 rounded-2xl shadow-[0_6px_22px_rgba(7,16,32,0.05)] overflow-hidden flex flex-col">
          {/* Calm Deep-Navy Directions Header */}
          <div className="px-5 py-4 bg-gradient-to-br from-[#071020] to-[#0E203E] text-white space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Navigation className="w-4 h-4 text-[#93C5FD]" strokeWidth={2.2} />
                <h2 className="font-display text-base font-semibold tracking-tight">
                  Directions
                </h2>
              </div>

              {/* Accessible Step-Free Toggle Switch */}
              <button
                type="button"
                role="switch"
                aria-checked={accessibleOnly}
                onClick={() => setAccessibleOnly((v) => !v)}
                className="inline-flex items-center gap-2 text-[11px] font-medium text-white/90 cursor-pointer"
                title="Prefer step-free lift routes only"
              >
                <span className="inline-flex items-center gap-1">
                  <Accessibility className="w-3.5 h-3.5 text-[#93C5FD]" />
                  Step-free
                </span>
                <span
                  className={`relative w-8 h-4.5 rounded-full transition-colors ${
                    accessibleOnly ? 'bg-[#1677F2]' : 'bg-white/25'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform ${
                      accessibleOnly ? 'translate-x-3.5' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            </div>

            {/* From -> To Visual Timeline Selectors */}
            <div className="flex items-center gap-2.5">
              <div className="flex flex-col items-center gap-1 py-2 shrink-0" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-[#60A5FA] ring-2 ring-[#60A5FA]/35" />
                <span className="w-[1.5px] h-7 border-l border-dashed border-white/30" />
                <MapPin className="w-3.5 h-3.5 text-[#FF8A1F]" strokeWidth={2.5} />
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <select
                  id="nav-from"
                  aria-label="Starting Point"
                  value={fromCode}
                  onChange={(e) => handleSetStart(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-[13px] font-medium bg-white/10 hover:bg-white/15 border border-white/18 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#60A5FA] cursor-pointer"
                >
                  {locations.map((loc) => (
                    <option key={loc.code} value={loc.code} className="text-[#0B1428]">
                      {loc.name} ({loc.code}) &middot; {loc.floor_label}
                    </option>
                  ))}
                </select>

                <select
                  id="nav-to"
                  aria-label="Destination"
                  value={toCode}
                  onChange={(e) => handleSetDestination(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-[13px] font-medium bg-white/10 hover:bg-white/15 border border-white/18 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#FF8A1F] cursor-pointer"
                >
                  {locations.map((loc) => (
                    <option key={loc.code} value={loc.code} className="text-[#0B1428]">
                      {loc.name} ({loc.code}) &middot; {loc.floor_label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => {
                  stopVoice();
                  setFromCode(toCode);
                  setToCode(fromCode);
                  setNavigationActive(true);
                }}
                aria-label="Swap starting point and destination"
                title="Swap locations"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/18 flex items-center justify-center text-white transition-colors shrink-0 cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Route Summary Metrics & Controls */}
          {route ? (
            <>
              <div className="px-5 py-3.5 bg-[#F4F7FC] border-b border-slate-200/80 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-2xl font-extrabold text-[#0B1428] tabular-nums">
                        {route.total_distance_m}m
                      </span>
                      <span className="text-xs font-bold text-[#1677F2]">
                        ~{route.estimated_walk_mins} min walk
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[#475569] mt-0.5">
                      {route.floor_changes > 0
                        ? `${route.floor_changes} floor change${route.floor_changes > 1 ? 's' : ''} via ${
                            route.uses_lift ? 'Main Lift' : 'Stairs'
                          }`
                        : `Same floor (${route.from.floor_label})`}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleStopAndResetNavigation}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold text-[#DC2626] bg-white border border-red-200 hover:bg-[#FEF2F2] transition-colors cursor-pointer shrink-0"
                    title="Stop and clear navigation"
                  >
                    <X className="w-3.5 h-3.5" />
                    Clear
                  </button>
                </div>

                {/* Current Step & Next Direction Summary */}
                {activeStep && (
                  <div className="rounded-xl bg-white border border-slate-200/85 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[#1D4ED8]">
                      <span>
                        Step {currentStepIdx + 1} of {route.steps.length}
                      </span>
                      <span className="font-mono text-[#64748B]">{activeStep.floor_label}</span>
                    </div>
                    <p className="text-xs font-semibold text-[#0B1428] leading-snug">
                      {lang === 'hi' ? activeStep.instruction_hi : activeStep.instruction_en}
                    </p>
                    {nextStep && (
                      <p className="text-[11px] text-[#64748B] pt-1 border-t border-slate-100 truncate">
                        <strong className="text-[#334155]">Next:</strong>{' '}
                        {lang === 'hi' ? nextStep.instruction_hi : nextStep.instruction_en}
                      </p>
                    )}
                  </div>
                )}

                {/* Voice Navigation Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex p-0.5 bg-slate-200/75 rounded-full text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        stopVoice();
                        setLang('en');
                      }}
                      className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer transition-colors ${
                        lang === 'en' ? 'bg-white text-[#0B1428] shadow-xs' : 'text-[#64748B]'
                      }`}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopVoice();
                        setLang('hi');
                      }}
                      className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer transition-colors ${
                        lang === 'hi' ? 'bg-white text-[#0B1428] shadow-xs' : 'text-[#64748B]'
                      }`}
                    >
                      हिन्दी
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!voiceActive ? (
                      <button
                        type="button"
                        onClick={handleStartVoice}
                        className="alb-btn-press inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold text-white bg-[#1677F2] rounded-full hover:bg-[#102B56] cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        Voice Guide
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopVoice}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold text-white bg-[#DC2626] rounded-full hover:bg-[#B91C1C] cursor-pointer"
                      >
                        <Square className="w-3 h-3" />
                        Stop Voice
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      aria-label={muted ? 'Unmute voice' : 'Mute voice'}
                      className="p-1.5 rounded-full bg-white border border-slate-200 text-[#102B56] hover:bg-slate-50 cursor-pointer"
                    >
                      {muted ? (
                        <VolumeX className="w-3.5 h-3.5" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {!speechSupported && (
                <p className="mx-4 mt-3 text-[11px] text-[#9A3412] bg-[#FFF7ED] border border-[#FED7AA] rounded-lg p-2.5">
                  Browser Text-to-Speech unavailable. All text directions remain active below.
                </p>
              )}

              {/* Step Navigation Bar */}
              <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[#64748B]">
                  Step-by-step route
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={currentStepIdx <= 0}
                    onClick={() => speakStep(Math.max(0, currentStepIdx - 1), false)}
                    className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md border border-slate-200 text-[#102B56] disabled:opacity-40 cursor-pointer hover:bg-slate-50"
                  >
                    <SkipBack className="w-3 h-3" /> Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => speakStep(currentStepIdx, false)}
                    className="p-1 rounded-md border border-slate-200 text-[#102B56] cursor-pointer hover:bg-slate-50"
                    title="Repeat current step"
                    aria-label="Repeat current step"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={currentStepIdx >= route.steps.length - 1}
                    onClick={() =>
                      speakStep(Math.min(route.steps.length - 1, currentStepIdx + 1), false)
                    }
                    className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md border border-slate-200 text-[#102B56] disabled:opacity-40 cursor-pointer hover:bg-slate-50"
                  >
                    Next <SkipForward className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Scrollable Turn-by-Turn Directions Timeline */}
              <ol className="divide-y divide-slate-100 max-h-[340px] xl:max-h-[410px] overflow-y-auto px-2 py-1">
                {route.steps.map((step, idx) => {
                  const active = idx === currentStepIdx;
                  const kind = getStepDirectionKind(route, idx);
                  return (
                    <li
                      key={`${step.step_number}-${step.code}`}
                      onClick={() => speakStep(idx, false)}
                      className={`my-1 px-3 py-2.5 rounded-xl flex items-start gap-3 cursor-pointer transition-all ${
                        active
                          ? 'bg-[#EBF4FF] ring-1 ring-[#1677F2]/30'
                          : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                          active
                            ? 'bg-[#1677F2] shadow-[0_4px_10px_rgba(22,119,242,0.3)]'
                            : kind === 'arrive'
                              ? 'bg-[#FFF2E6]'
                              : step.is_floor_change
                                ? 'bg-[#E0F2FE]'
                                : 'bg-[#F1F5F9]'
                        }`}
                      >
                        <StepDirectionIcon kind={kind} active={active} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs sm:text-[13px] leading-snug ${
                            active
                              ? 'font-bold text-[#0B1428]'
                              : 'font-medium text-[#334155]'
                          }`}
                        >
                          {lang === 'hi' ? step.instruction_hi : step.instruction_en}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#64748B]">
                          {step.distance_m > 0 && (
                            <span className="inline-flex items-center gap-0.5 font-mono font-semibold text-[#1677F2] tabular-nums">
                              <Footprints className="w-3 h-3" />
                              {step.distance_m}m
                            </span>
                          )}
                          <span className="font-mono">{step.code}</span>
                          <span>· {step.floor_label}</span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </>
          ) : (
            <div className="p-6 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[#EBF4FF] text-[#1677F2] flex items-center justify-center mx-auto">
                <Navigation className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="font-display text-sm font-bold text-[#0B1428]">
                  Navigation Stopped
                </p>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Select a department on the map or choose a destination above to display the animated indoor route.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNavigationActive(true)}
                className="alb-btn-press inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#FF9F2E] to-[#FF7B1A] hover:brightness-105 rounded-full cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                Start Navigation
              </button>
            </div>
          )}
        </aside>

        {/* RIGHT: Upgraded Interactive 2D Hospital Floor Map Canvas */}
        <div className="xl:col-span-8">
          <HospitalFloorCanvas
            floors={floors}
            activeFloor={activeFloor}
            onFloorChange={setActiveFloor}
            locations={locations}
            edges={edges}
            fromCode={navigationActive ? fromCode : ''}
            toCode={navigationActive ? toCode : ''}
            route={navigationActive ? route : null}
            routeVersion={routeVersion}
            activeStepCode={voiceActive && activeStep ? activeStep.code : null}
            accessibleOnly={accessibleOnly}
            onSelectDestination={handleSetDestination}
            onSelectStart={handleSetStart}
            selectedPopupCode={selectedPopupCode}
            onSelectPopup={setSelectedPopupCode}
          />
        </div>
      </div>

      {/* Bottom: Clean Searchable Hospital Locations Directory */}
      <section className="bg-white border border-slate-200/85 rounded-2xl overflow-hidden shadow-[0_4px_16px_rgba(7,16,32,0.04)]">
        <div className="p-4 sm:p-5 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#F8FAFC]">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display font-bold text-[#0B1428] flex items-center gap-2 text-base mr-1">
              <MapPin className="w-4.5 h-4.5 text-[#1D4ED8]" strokeWidth={2} />
              Hospital Directory
              <span className="text-xs font-mono font-medium text-[#64748B] tabular-nums">
                ({filteredLocations.length})
              </span>
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1 text-[11px] font-medium rounded-full cursor-pointer transition-colors ${
                    category === cat
                      ? 'bg-[#0A2558] text-white'
                      : 'bg-white text-[#475569] border border-slate-200 hover:border-slate-300 hover:text-[#0B1428]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2"
              strokeWidth={2}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search X-Ray, Cardiology, Pharmacy..."
              className="w-full pl-9 pr-9 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-[#1677F2]/30 focus:border-[#1677F2]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#64748B] hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-5 grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {filteredLocations.map((loc) => {
            const selected = navigationActive && loc.code === toCode;
            const style = getCategoryStyle(loc.category);
            return (
              <button
                key={loc.code}
                type="button"
                onClick={() => {
                  setActiveFloor(loc.floor_number);
                  setSelectedPopupCode(loc.code);
                }}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer group ${
                  selected
                    ? 'bg-[#FFF8F1] border-[#FF8A1F]'
                    : 'bg-white border-slate-200/85 hover:border-[#1677F2]/40 hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0B1428] flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: style.color }}
                      />
                      <span className="truncate">{loc.name}</span>
                    </p>
                    <p className="text-xs text-[#64748B] mt-1 line-clamp-2 leading-relaxed">
                      {loc.description}
                    </p>
                  </div>
                  <span className="font-mono text-[10px] font-medium text-[#64748B] shrink-0">
                    {loc.code}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px]">
                  <span className="font-medium text-[#475569]">
                    {loc.floor_label}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-medium"
                    style={{ backgroundColor: style.bg, color: style.color }}
                  >
                    {loc.category}
                  </span>
                </div>
              </button>
            );
          })}

          {filteredLocations.length === 0 && (
            <p className="col-span-full py-10 text-center text-sm text-[#64748B]">
              No matching locations found. Try &ldquo;X-Ray&rdquo;, &ldquo;Cardiology&rdquo;, or &ldquo;Pharmacy&rdquo;.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
