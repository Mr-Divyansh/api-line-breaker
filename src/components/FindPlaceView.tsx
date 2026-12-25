import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Accessibility,
  ArrowRight,
  CheckCircle2,
  Compass,
  Loader2,
  LocateFixed,
  MapPin,
  Maximize2,
  Navigation,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import type {
  HospitalFloor,
  HospitalLocation,
  LocationCategory,
  NavigationRouteResult,
} from '../types';

interface LocationsResponse {
  floors: HospitalFloor[];
  locations: HospitalLocation[];
  edges: { from_code: string; to_code: string; weight: number; is_vertical?: boolean; corridor_label?: string }[];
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

function categoryAccent(cat: LocationCategory): string {
  switch (cat) {
    case 'Emergency':
      return '#DC4545';
    case 'Department':
      return '#1769E0';
    case 'Diagnostics':
      return '#0284C7';
    case 'Transit':
      return '#123B66';
    case 'Entrance':
      return '#16A36A';
    case 'Ward':
      return '#4F46E5';
    default:
      return '#64748B';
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
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [route, setRoute] = useState<NavigationRouteResult | null>(null);
  const [routeVersion, setRouteVersion] = useState(0);
  const [routeError, setRouteError] = useState<string | null>(null);

  // Get Location state
  const [geoState, setGeoState] = useState<GeoState>('idle');
  const geoSupported = typeof navigator !== 'undefined' && 'geolocation' in navigator;

  // Interactive Zoom & Pan state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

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
      const qs = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${stepFree ? '&accessible=true' : ''}`;
      const res = await apiRequest<NavigationRouteResult>(`/navigation/route?${qs}`);
      setRoute(res);
      setRouteVersion((v) => v + 1);
      setActiveFloor(res.from.floor_number);
      setCurrentStepIdx(0);
      setZoom(1);
      setPan({ x: 0, y: 0 });
    } catch (err) {
      setRoute(null);
      setRouteError(err instanceof ApiError ? err.message : 'Unable to compute indoor route.');
    }
  }, []);

  useEffect(() => {
    if (initialFromCode) setFromCode(initialFromCode);
    if (initialToCode) setToCode(initialToCode);
  }, [initialFromCode, initialToCode]);

  useEffect(() => {
    if (fromCode && toCode && locations.length > 0) {
      fetchRoute(fromCode, toCode, accessibleOnly);
    }
  }, [fromCode, toCode, accessibleOnly, locations.length, fetchRoute]);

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

  const handleGeoCheck = () => {
    if (!geoSupported) {
      setGeoState('unavailable');
      return;
    }
    setGeoState('loading');
    navigator.geolocation.getCurrentPosition(
      () => {
        setGeoState('granted');
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGeoState('denied');
        } else {
          setGeoState('unavailable');
        }
      },
      { timeout: 6000 },
    );
  };

  // Pan & Zoom handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('g[data-node="true"]')) return;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({
      x: Math.max(-260, Math.min(260, dragStartRef.current.panX + dx)),
      y: Math.max(-180, Math.min(180, dragStartRef.current.panY + dy)),
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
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
  const floorLocations = locations.filter((l) => l.floor_number === activeFloor);
  const floorEdges = edges.filter((e) => {
    const a = floorLocations.find((l) => l.code === e.from_code);
    const b = floorLocations.find((l) => l.code === e.to_code);
    return Boolean(a && b);
  });

  const activeRouteEdges = (route?.edges ?? []).filter((e) => !e.is_vertical && e.floor_number === activeFloor);
  const routeNodeCodes = new Set((route?.node_path ?? []).map((n) => n.code));

  const isRouteEdge = (a: string, b: string) =>
    activeRouteEdges.some(
      (e) =>
        (e.from_code === a && e.to_code === b) || (e.from_code === b && e.to_code === a),
    );

  const traversedFloors = route?.floors_traversed ?? [];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#1769E0] mb-1">
            DEMO / SAMPLE INDOOR MAP · Multi-Floor Corridor Routing
          </p>
          <h1 className="font-display text-3xl font-extrabold text-[#123B66]">
            Find a Place
          </h1>
          <p className="mt-1 text-sm text-[#64748B] max-w-2xl">
            Navigate between hospital departments, diagnostics, pharmacies, lifts, and emergency entrances with turn-by-turn English &amp; Hindi voice directions.
          </p>
        </div>
      </div>

      {/* REDESIGNED: Prominent "Where are you currently?" Get Location + Route Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-5 border-b border-slate-200">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#EAF3FF] text-[#1769E0] flex items-center justify-center shrink-0">
              <LocateFixed className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#123B66]">
                Where are you currently?
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5 max-w-xl leading-relaxed">
                Standard phone GPS cannot pinpoint exact indoor hospital rooms. Confirm your location permission below or pick the nearest landmark sign.
              </p>
              {startLocation && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A36A]">
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
                  Starting at {startLocation.name} ({startLocation.code}) · {startLocation.floor_label}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {geoSupported ? (
              <button
                type="button"
                onClick={handleGeoCheck}
                disabled={geoState === 'loading'}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] disabled:opacity-70 transition-colors cursor-pointer"
              >
                {geoState === 'loading' ? (
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                ) : (
                  <LocateFixed className="w-4 h-4" strokeWidth={1.75} />
                )}
                {geoState === 'loading' ? 'Checking Location...' : 'Use Current Location'}
              </button>
            ) : (
              <span className="text-xs text-[#64748B] bg-slate-100 px-3 py-2 rounded-lg">
                Location services unavailable — pick manually
              </span>
            )}
          </div>
        </div>

        {/* Clean Location State Feedback */}
        {geoState === 'granted' && (
          <div className="p-3.5 rounded-xl bg-[#EAF3FF]/70 border border-[#1769E0]/25 text-xs text-[#123B66] flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Location access allowed.</strong> Because indoor rooms share the same building coordinates, please select the exact entrance or landmark sign nearest to you below.
            </span>
          </div>
        )}
        {geoState === 'denied' && (
          <div className="p-3.5 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-xs text-[#92400E]">
            Location access was declined. No problem — simply tap your nearest starting point below to get full indoor directions.
          </div>
        )}
        {geoState === 'unavailable' && (
          <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-[#475569]">
            We couldn&apos;t access your device location right now. Please select your starting point manually from the buttons or dropdown below.
          </div>
        )}

        {/* Quick Landmark Chips + From/To Pickers */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#64748B] mr-1">Quick start:</span>
            {QUICK_STARTS.map((qs) => {
              const active = fromCode === qs.code;
              return (
                <button
                  key={qs.code}
                  type="button"
                  onClick={() => {
                    stopVoice();
                    setFromCode(qs.code);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#123B66] text-white border-[#123B66]'
                      : 'bg-white text-[#123B66] border-slate-300 hover:bg-[#EAF3FF] hover:border-[#1769E0]/50'
                  }`}
                >
                  {qs.label} <span className="font-mono opacity-75 ml-0.5">{qs.code}</span>
                </button>
              );
            })}
          </div>

          <div className="grid md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5">
              <label htmlFor="nav-from" className="block text-xs font-semibold text-[#123B66] mb-1">
                Starting Point
              </label>
              <select
                id="nav-from"
                value={fromCode}
                onChange={(e) => {
                  stopVoice();
                  setFromCode(e.target.value);
                }}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#172B4D] focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
              >
                {locations.map((loc) => (
                  <option key={loc.code} value={loc.code}>
                    {loc.name} ({loc.code}) · {loc.floor_label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-5">
              <label htmlFor="nav-to" className="block text-xs font-semibold text-[#123B66] mb-1">
                Destination
              </label>
              <select
                id="nav-to"
                value={toCode}
                onChange={(e) => {
                  stopVoice();
                  setToCode(e.target.value);
                }}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#172B4D] focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
              >
                {locations.map((loc) => (
                  <option key={loc.code} value={loc.code}>
                    {loc.name} ({loc.code}) · {loc.floor_label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  stopVoice();
                  setFromCode(toCode);
                  setToCode(fromCode);
                }}
                className="w-full py-2.5 px-3 text-xs font-semibold text-[#123B66] border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Swap
              </button>
              <button
                type="button"
                onClick={() => setAccessibleOnly((v) => !v)}
                aria-pressed={accessibleOnly}
                title="Step-free lift route only"
                className={`px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                  accessibleOnly
                    ? 'bg-[#1769E0] text-white border-[#1769E0]'
                    : 'bg-white text-[#123B66] border-slate-300 hover:bg-[#EAF3FF]'
                }`}
              >
                <Accessibility className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {routeError && (
        <div role="alert" className="p-4 rounded-xl border border-[#DC4545]/30 bg-[#DC4545]/5 text-sm text-[#DC4545] font-medium">
          {routeError}
        </div>
      )}

      {/* Main Layout: Spacious Interactive Map + Directory */}
      <div className="grid xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-9 space-y-5">
          {/* Interactive Indoor Floor Map */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            {/* Floor Switcher & Map Toolbar */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-[#F8FAFC]">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-200/75 rounded-lg">
                  {floors.map((fl) => {
                    const hasRoute = traversedFloors.includes(fl.floor_number);
                    const active = activeFloor === fl.floor_number;
                    return (
                      <button
                        key={fl.floor_number}
                        type="button"
                        onClick={() => setActiveFloor(fl.floor_number)}
                        className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-white text-[#123B66] shadow-xs'
                            : 'text-[#64748B] hover:text-[#123B66]'
                        }`}
                      >
                        {fl.label}
                        {hasRoute && (
                          <span
                            aria-label="Route passes through this floor"
                            className={`ml-1.5 inline-block w-1.5 h-1.5 rounded-full align-middle ${
                              active ? 'bg-[#1769E0]' : 'bg-[#16A36A]'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
                {accessibleOnly && (
                  <span className="text-[11px] font-semibold text-[#1769E0]">
                    Step-free (Lift only)
                  </span>
                )}
              </div>

              {/* Zoom Controls */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.2).toFixed(2))))}
                  aria-label="Zoom out"
                  className="p-2 rounded-lg border border-slate-300 bg-white text-[#123B66] hover:bg-[#EAF3FF] cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" strokeWidth={1.75} />
                </button>
                <span className="font-mono text-xs font-semibold text-[#64748B] w-11 text-center tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))}
                  aria-label="Zoom in"
                  className="p-2 rounded-lg border border-slate-300 bg-white text-[#123B66] hover:bg-[#EAF3FF] cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  aria-label="Reset map view"
                  className="p-2 rounded-lg border border-slate-300 bg-white text-[#123B66] hover:bg-[#EAF3FF] cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* Floor Summary + Multi-Floor Jump */}
            <div className="px-5 py-2.5 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
              <span>{floors.find((f) => f.floor_number === activeFloor)?.wing_summary}</span>
              {traversedFloors.length > 1 && (
                <div className="flex items-center gap-1.5 text-[#123B66] font-medium">
                  <span>Route floors:</span>
                  {traversedFloors.map((fn, idx) => (
                    <span key={fn} className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setActiveFloor(fn)}
                        className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold cursor-pointer ${
                          activeFloor === fn ? 'bg-[#1769E0] text-white' : 'bg-[#EAF3FF] text-[#1769E0]'
                        }`}
                      >
                        {fn === 0 ? 'G' : `${fn}F`}
                      </button>
                      {idx < traversedFloors.length - 1 && <ArrowRight className="w-3 h-3 text-[#64748B]" />}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Large Pan/Zoom SVG Blueprint Canvas */}
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className={`relative w-full h-[460px] sm:h-[540px] lg:h-[600px] bg-[#F1F5F9] overflow-hidden select-none touch-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              <div
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transformOrigin: 'center center',
                  transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="w-full h-full flex items-center justify-center p-2 sm:p-4"
              >
                <svg
                  viewBox="0 0 960 560"
                  className="w-full h-full max-w-[960px] drop-shadow-xs"
                  role="img"
                  aria-label={`Interactive virtual floor map for ${floors.find((f) => f.floor_number === activeFloor)?.label ?? 'hospital floor'}`}
                >
                  <defs>
                    <pattern id="alb-blueprint-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                      <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#E2E8F0" strokeWidth="0.7" />
                    </pattern>
                  </defs>

                  {/* Outer Building Shell */}
                  <rect x="20" y="20" width="920" height="520" rx="18" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2.5" />
                  <rect x="26" y="26" width="908" height="508" rx="14" fill="url(#alb-blueprint-grid)" />

                  {/* Architectural Wing Zones */}
                  <rect x="44" y="44" width="295" height="175" rx="12" fill="#EAF3FF" fillOpacity="0.45" stroke="#BFDBFE" strokeWidth="1.2" />
                  <text x="60" y="68" fontSize="11" fontWeight="700" fill="#1769E0" opacity="0.75">
                    {activeFloor === 0 ? 'WEST LOBBY & REGISTRATION' : activeFloor === 1 ? 'ORTHOPAEDICS & SKIN WING' : 'CARDIOLOGY & SPECIALTY WING'}
                  </text>

                  <rect x="570" y="44" width="345" height="175" rx="12" fill="#E0F2FE" fillOpacity="0.45" stroke="#BAE6FD" strokeWidth="1.2" />
                  <text x="586" y="68" fontSize="11" fontWeight="700" fill="#0284C7" opacity="0.8">
                    {activeFloor === 0 ? 'PHARMACY & DENTAL CORRIDOR' : activeFloor === 1 ? 'RADIOLOGY & IMAGING SUITE' : 'DIAGNOSTIC LABORATORY'}
                  </text>

                  <rect x="378" y="190" width="295" height="130" rx="12" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="4 4" />
                  <text x="525" y="210" textAnchor="middle" fontSize="10" fontWeight="700" fill="#64748B">
                    CENTRAL VERTICAL TRANSIT CORE
                  </text>

                  {activeFloor === 0 && (
                    <>
                      <rect x="735" y="210" width="180" height="290" rx="12" fill="#FEE2E2" fillOpacity="0.52" stroke="#FCA5A5" strokeWidth="1.5" />
                      <text x="825" y="232" textAnchor="middle" fontSize="10" fontWeight="800" fill="#DC4545">
                        24/7 EMERGENCY ZONE
                      </text>
                      <rect x="44" y="340" width="305" height="155" rx="12" fill="#ECFDF5" fillOpacity="0.5" stroke="#A7F3D0" strokeWidth="1.2" />
                      <text x="60" y="362" fontSize="10" fontWeight="700" fill="#16A36A">
                        MAIN ENTRANCE &amp; HELP DESK
                      </text>
                    </>
                  )}

                  {/* Subtle Compass Rose */}
                  <g transform="translate(895, 505)" opacity="0.6">
                    <circle r="14" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1" />
                    <path d="M 0 -9 L 3 2 L 0 0 L -3 2 Z" fill="#123B66" />
                    <text y="-17" textAnchor="middle" fontSize="9" fontWeight="700" fill="#123B66">N</text>
                  </g>

                  {/* Base Hospital Corridors */}
                  {floorEdges.map((edge) => {
                    const a = floorLocations.find((l) => l.code === edge.from_code)!;
                    const b = floorLocations.find((l) => l.code === edge.to_code)!;
                    return (
                      <g key={`${edge.from_code}-${edge.to_code}`}>
                        <line
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke="#CBD5E1"
                          strokeWidth="12"
                          strokeLinecap="round"
                        />
                        <line
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke="#F8FAFC"
                          strokeWidth="7"
                          strokeLinecap="round"
                        />
                      </g>
                    );
                  })}

                  {/* Active Highlighted Route Path (Animated) */}
                  {floorEdges.map((edge) => {
                    const a = floorLocations.find((l) => l.code === edge.from_code)!;
                    const b = floorLocations.find((l) => l.code === edge.to_code)!;
                    if (!isRouteEdge(a.code, b.code)) return null;
                    return (
                      <g key={`route-${routeVersion}-${edge.from_code}-${edge.to_code}`}>
                        <line
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke="#1769E0"
                          strokeWidth="15"
                          strokeOpacity="0.2"
                          strokeLinecap="round"
                        />
                        <line
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke="#1769E0"
                          strokeWidth="6"
                          strokeDasharray="160"
                          strokeLinecap="round"
                          className="alb-route-draw"
                        />
                        <line
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke="#FFFFFF"
                          strokeWidth="2.5"
                          strokeDasharray="8 10"
                          strokeLinecap="round"
                          className="alb-route-flow"
                        />
                      </g>
                    );
                  })}

                  {/* Location Nodes with Non-Overlapping Labels */}
                  {floorLocations.map((loc) => {
                    const isStart = loc.code === fromCode;
                    const isDest = loc.code === toCode;
                    const onPath = routeNodeCodes.has(loc.code);
                    const isVoiceStep =
                      route?.steps[currentStepIdx]?.code === loc.code && voiceActive;
                    const accent = isStart
                      ? '#16A36A'
                      : isDest
                        ? loc.category === 'Emergency'
                          ? '#DC4545'
                          : '#1769E0'
                        : onPath
                          ? '#1769E0'
                          : categoryAccent(loc.category);

                    // Smart label placement below or above node so text stays strictly inside frame
                    const placeAbove = loc.y > 400;
                    const labelY = placeAbove ? loc.y - 54 : loc.y + 18;

                    return (
                      <g
                        key={loc.code}
                        data-node="true"
                        onClick={() => {
                          stopVoice();
                          setToCode(loc.code);
                        }}
                        className="cursor-pointer"
                      >
                        {(isStart || isDest || isVoiceStep) && (
                          <circle
                            cx={loc.x}
                            cy={loc.y}
                            r={isVoiceStep ? 26 : 22}
                            fill={accent}
                            fillOpacity="0.22"
                            className={isDest || isVoiceStep ? 'alb-pulse-ring' : undefined}
                          />
                        )}
                        <circle
                          cx={loc.x}
                          cy={loc.y}
                          r={isStart || isDest ? 14 : onPath ? 11 : 10}
                          fill={isStart || isDest ? accent : '#FFFFFF'}
                          stroke={accent}
                          strokeWidth={isStart || isDest ? 3.5 : 2.5}
                        />
                        {(isStart || isDest) && (
                          <circle cx={loc.x} cy={loc.y} r="4.5" fill="#FFFFFF" />
                        )}
                        <rect
                          x={loc.x - 68}
                          y={labelY}
                          width="136"
                          height="36"
                          rx="7"
                          fill="#FFFFFF"
                          fillOpacity="0.97"
                          stroke={isDest || isStart ? accent : '#CBD5E1'}
                          strokeWidth={isDest || isStart ? 1.8 : 1}
                        />
                        <text
                          x={loc.x}
                          y={labelY + 15}
                          textAnchor="middle"
                          fontSize="11.5"
                          fontWeight="700"
                          fill="#123B66"
                        >
                          {loc.name}
                        </text>
                        <text
                          x={loc.x}
                          y={labelY + 29}
                          textAnchor="middle"
                          fontSize="9.5"
                          fontFamily="JetBrains Mono, monospace"
                          fill={accent}
                          fontWeight="700"
                        >
                          {loc.code}{!loc.is_accessible ? ' · STAIRS' : ''}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Map Legend Footer */}
            <div className="px-5 py-3 bg-[#F8FAFC] border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#16A36A]" /> Start
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1769E0]" /> Destination
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#DC4545]" /> Emergency
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[#1769E0]" strokeWidth={1.75} /> Drag to pan · Tap any room as destination
                </span>
              </div>
              <span>Sample Demo Blueprint</span>
            </div>
          </div>

          {/* Step-by-Step Directions & Voice Guidance */}
          {route && (
            <div className="alb-panel-enter bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#1769E0]">
                    {route.from.name} ({route.from.code}) → {route.to.name} ({route.to.code})
                  </p>
                  <h2 className="font-display text-xl font-bold text-[#123B66] mt-0.5">
                    {route.total_distance_m}m · ~{route.estimated_walk_mins} min walk
                    {route.floor_changes > 0 && ` · ${route.floor_changes} floor change${route.floor_changes > 1 ? 's' : ''}`}
                  </h2>
                </div>

                {/* Voice Navigation Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex p-0.5 bg-slate-100 rounded-md text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        stopVoice();
                        setLang('en');
                      }}
                      className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                        lang === 'en' ? 'bg-white text-[#123B66] shadow-xs' : 'text-[#64748B]'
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
                      className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                        lang === 'hi' ? 'bg-white text-[#123B66] shadow-xs' : 'text-[#64748B]'
                      }`}
                    >
                      हिन्दी
                    </button>
                  </div>

                  {!voiceActive ? (
                    <button
                      type="button"
                      onClick={handleStartVoice}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1769E0] rounded-lg hover:bg-[#123B66] cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Start Voice Navigation
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopVoice}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#DC4545] rounded-lg hover:bg-[#b93838] cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Stop Voice
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label={muted ? 'Unmute voice' : 'Mute voice'}
                    className="p-2 rounded-lg border border-slate-300 text-[#123B66] hover:bg-slate-50 cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-3.5 h-3.5" strokeWidth={1.75} /> : <Volume2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
                  </button>
                </div>
              </div>

              {!speechSupported && (
                <p className="text-xs text-[#92400E] bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-lg p-3">
                  Your browser does not support spoken Text-to-Speech. All corridor turn-by-turn text directions remain available below.
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 text-xs">
                <span className="font-medium text-[#64748B]">
                  Step {currentStepIdx + 1} of {route.steps.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentStepIdx <= 0}
                    onClick={() => speakStep(Math.max(0, currentStepIdx - 1), false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-[#123B66] disabled:opacity-40 cursor-pointer"
                  >
                    <SkipBack className="w-3 h-3" strokeWidth={1.75} /> Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => speakStep(currentStepIdx, false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-[#123B66] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" strokeWidth={1.75} /> Repeat
                  </button>
                  <button
                    type="button"
                    disabled={currentStepIdx >= route.steps.length - 1}
                    onClick={() => speakStep(Math.min(route.steps.length - 1, currentStepIdx + 1), false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-[#123B66] disabled:opacity-40 cursor-pointer"
                  >
                    Next <SkipForward className="w-3 h-3" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              <ol className="divide-y divide-slate-100">
                {route.steps.map((step, idx) => {
                  const active = idx === currentStepIdx;
                  return (
                    <li
                      key={`${step.step_number}-${step.code}`}
                      onClick={() => speakStep(idx, false)}
                      className={`py-3 px-3 rounded-lg flex items-start gap-3 cursor-pointer transition-colors ${
                        active ? 'bg-[#EAF3FF]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                          active ? 'bg-[#1769E0] text-white' : 'bg-slate-200 text-[#64748B]'
                        }`}
                      >
                        {step.step_number}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[#172B4D]">
                          {lang === 'hi' ? step.instruction_hi : step.instruction_en}
                        </p>
                        <p className="text-xs text-[#64748B] font-mono mt-0.5">
                          {step.code} · {step.floor_label}
                          {step.corridor_label ? ` · ${step.corridor_label}` : ''}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>

        {/* Right: Searchable Hospital Locations Directory */}
        <div className="xl:col-span-3 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <h2 className="font-display font-bold text-[#123B66] flex items-center gap-2 text-sm">
              <Navigation className="w-4 h-4 text-[#1769E0]" strokeWidth={1.75} />
              Hospital Locations ({filteredLocations.length})
            </h2>
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search X-Ray, Pharmacy..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                    category === cat
                      ? 'bg-[#123B66] text-white'
                      : 'bg-slate-100 text-[#64748B] hover:text-[#123B66]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
            {filteredLocations.map((loc) => {
              const selected = loc.code === toCode;
              return (
                <button
                  key={loc.code}
                  type="button"
                  onClick={() => {
                    stopVoice();
                    setToCode(loc.code);
                    setActiveFloor(loc.floor_number);
                  }}
                  className={`w-full text-left p-3.5 hover:bg-[#EAF3FF]/50 transition-colors cursor-pointer ${
                    selected ? 'bg-[#EAF3FF]/75' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#123B66] flex items-center gap-1.5">
                        <MapPin
                          className="w-3.5 h-3.5 shrink-0"
                          strokeWidth={1.75}
                          style={{ color: categoryAccent(loc.category) }}
                        />
                        <span className="truncate">{loc.name}</span>
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5 line-clamp-2">{loc.description}</p>
                    </div>
                    <span className="font-mono text-[10px] font-semibold text-[#1769E0] shrink-0">
                      {loc.code}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#64748B]">
                    {loc.category} · {loc.floor_label}
                  </p>
                </button>
              );
            })}
            {filteredLocations.length === 0 && (
              <p className="p-6 text-center text-sm text-[#64748B]">
                No matching locations found. Try &ldquo;X-Ray&rdquo; or &ldquo;Pharmacy&rdquo;.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
