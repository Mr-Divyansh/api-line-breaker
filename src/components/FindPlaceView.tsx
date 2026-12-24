import { useState, useEffect, useCallback, useRef } from 'react';
import {
  LocateFixed,
  MapPin,
  Navigation,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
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
  edges: { from_code: string; to_code: string; weight: number }[];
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
  const [edges, setEdges] = useState<{ from_code: string; to_code: string; weight: number }[]>([]);
  const [activeFloor, setActiveFloor] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<'All' | LocationCategory>('All');
  const [fromCode, setFromCode] = useState<string>(initialFromCode || 'ENT-01');
  const [toCode, setToCode] = useState<string>(initialToCode || 'RAD-02');
  const [route, setRoute] = useState<NavigationRouteResult | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [geoNote, setGeoNote] = useState<string | null>(null);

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

  const fetchRoute = useCallback(async (from: string, to: string) => {
    setRouteError(null);
    try {
      const res = await apiRequest<NavigationRouteResult>(
        `/navigation/route?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      );
      setRoute(res);
      setActiveFloor(res.from.floor_number);
      setCurrentStepIdx(0);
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
      fetchRoute(fromCode, toCode);
    }
  }, [fromCode, toCode, locations.length, fetchRoute]);

  // Stop speech when unmounting or stopping voice navigation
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
          stepTimerRef.current = setTimeout(() => speakStep(stepIdx + 1, true), 3200);
        } else if (autoAdvance) {
          setVoiceActive(false);
        }
        return;
      }

      window.speechSynthesis.cancel();
      const text = lang === 'hi' ? step.instruction_hi : step.instruction_en;
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang === 'hi' ? 'hi-IN' : 'en-US';
      utter.rate = 0.96;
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
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoNote(
        'Location services are unavailable in this browser. Please select your current hospital room manually (for example, Main Entrance ENT-01).',
      );
      return;
    }
    setGeoNote('Checking browser location permission...');
    navigator.geolocation.getCurrentPosition(
      () => {
        setGeoNote(
          'Location permission granted. Because standard GPS cannot pinpoint exact indoor hospital rooms, please confirm or choose your starting point manually below.',
        );
      },
      () => {
        setGeoNote(
          'Location permission was skipped. Indoor demo routing works fully with manual starting point selection.',
        );
      },
      { timeout: 4000 },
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

  const floorLocations = locations.filter((l) => l.floor_number === activeFloor);
  const floorEdges = edges.filter((e) => {
    const a = floorLocations.find((l) => l.code === e.from_code);
    const b = floorLocations.find((l) => l.code === e.to_code);
    return Boolean(a && b);
  });

  const activeRouteEdges = (route?.edges ?? []).filter((e) => e.floor_number === activeFloor);
  const routeNodeCodes = new Set((route?.node_path ?? []).map((n) => n.code));

  const isRouteEdge = (a: string, b: string) =>
    activeRouteEdges.some(
      (e) =>
        (e.from_code === a && e.to_code === b) || (e.from_code === b && e.to_code === a),
    );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#1769E0] mb-1">
            DEMO MODE — SIMULATED INDOOR HOSPITAL MAP
          </p>
          <h1 className="font-display text-3xl font-extrabold text-[#123B66]">
            Find a Place
          </h1>
          <p className="mt-1.5 text-sm text-[#64748B] max-w-2xl">
            Search any department, diagnostic room, pharmacy, lift, or emergency area. Select your starting point to view the floor-by-floor route with optional voice directions.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGeoCheck}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#123B66] bg-white border border-slate-300 rounded-lg hover:bg-[#EAF3FF] cursor-pointer"
        >
          <LocateFixed className="w-4 h-4 text-[#1769E0]" />
          Check Location Permission
        </button>
      </div>

      {geoNote && (
        <div className="p-3.5 rounded-lg bg-[#EAF3FF]/70 border border-[#1769E0]/25 text-xs text-[#123B66]">
          {geoNote}
        </div>
      )}

      {/* Route Selection Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 grid md:grid-cols-12 gap-4 items-end">
        <div className="md:col-span-5">
          <label htmlFor="nav-from" className="block text-xs font-semibold text-[#123B66] mb-1">
            Starting Location
          </label>
          <select
            id="nav-from"
            value={fromCode}
            onChange={(e) => {
              stopVoice();
              setFromCode(e.target.value);
            }}
            className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#172B4D] focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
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
            className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-[#172B4D] focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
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
            Swap Points
          </button>
        </div>
      </div>

      {routeError && (
        <div role="alert" className="p-4 rounded-lg border border-[#DC4545]/30 bg-[#DC4545]/5 text-sm text-[#DC4545] font-medium">
          {routeError}
        </div>
      )}

      {/* Main Split: Interactive Map + Directory / Guidance */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Indoor Floor Map */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Floor Tabs */}
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-[#F8FAFC]">
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                {floors.map((fl) => {
                  const hasRouteOnFloor = (route?.node_path ?? []).some(
                    (n) => n.floor_number === fl.floor_number,
                  );
                  return (
                    <button
                      key={fl.floor_number}
                      type="button"
                      onClick={() => setActiveFloor(fl.floor_number)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        activeFloor === fl.floor_number
                          ? 'bg-white text-[#123B66] shadow-xs'
                          : 'text-[#64748B] hover:text-[#123B66]'
                      }`}
                    >
                      {fl.label}
                      {hasRouteOnFloor && activeFloor !== fl.floor_number && ' •'}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs text-[#64748B]">
                {floors.find((f) => f.floor_number === activeFloor)?.wing_summary}
              </span>
            </div>

            {/* SVG Virtual Hospital Map */}
            <div className="p-4 bg-[#F8FAFC]">
              <div className="relative w-full aspect-[800/460] bg-white border border-slate-200 rounded-lg overflow-hidden">
                <svg
                  viewBox="0 0 800 460"
                  className="w-full h-full"
                  role="img"
                  aria-label="Interactive virtual hospital indoor floor map"
                >
                  {/* Subtle building grid */}
                  <defs>
                    <pattern id="floor-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#F1F5F9" strokeWidth="1" />
                    </pattern>
                  </defs>
                  <rect x="0" y="0" width="800" height="460" fill="url(#floor-grid)" />
                  {/* Exterior building frame */}
                  <rect
                    x="36"
                    y="40"
                    width="728"
                    height="386"
                    rx="14"
                    fill="#FBFDFF"
                    stroke="#CBD5E1"
                    strokeWidth="2"
                  />

                  {/* Subtle zone shading */}
                  <rect x="52" y="56" width="230" height="145" rx="8" fill="#EAF3FF" fillOpacity="0.45" />
                  <rect x="518" y="56" width="230" height="145" rx="8" fill="#F1F5F9" fillOpacity="0.65" />
                  {activeFloor === 0 && (
                    <rect x="580" y="210" width="168" height="200" rx="8" fill="#FEE2E2" fillOpacity="0.55" />
                  )}

                  {/* Corridor Base Lines */}
                  {floorEdges.map((edge) => {
                    const a = floorLocations.find((l) => l.code === edge.from_code)!;
                    const b = floorLocations.find((l) => l.code === edge.to_code)!;
                    const highlighted = isRouteEdge(a.code, b.code);
                    if (highlighted) return null;
                    return (
                      <line
                        key={`${edge.from_code}-${edge.to_code}`}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke="#E2E8F0"
                        strokeWidth="8"
                        strokeLinecap="round"
                      />
                    );
                  })}

                  {/* Active Route Highlighted Path */}
                  {floorEdges.map((edge) => {
                    const a = floorLocations.find((l) => l.code === edge.from_code)!;
                    const b = floorLocations.find((l) => l.code === edge.to_code)!;
                    if (!isRouteEdge(a.code, b.code)) return null;
                    return (
                      <g key={`route-${edge.from_code}-${edge.to_code}`}>
                        <line
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke="#1769E0"
                          strokeWidth="12"
                          strokeOpacity="0.22"
                          strokeLinecap="round"
                        />
                        <line
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke="#1769E0"
                          strokeWidth="5"
                          strokeDasharray="10 6"
                          strokeLinecap="round"
                        />
                      </g>
                    );
                  })}

                  {/* Location Nodes */}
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

                    return (
                      <g
                        key={loc.code}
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
                            r={isVoiceStep ? 24 : 20}
                            fill={accent}
                            fillOpacity="0.18"
                          />
                        )}
                        <circle
                          cx={loc.x}
                          cy={loc.y}
                          r={isStart || isDest ? 12 : 9}
                          fill={isStart || isDest ? accent : '#FFFFFF'}
                          stroke={accent}
                          strokeWidth={isStart || isDest ? 3 : 2.5}
                        />
                        <rect
                          x={loc.x - 56}
                          y={loc.y + 14}
                          width="112"
                          height="30"
                          rx="5"
                          fill="#FFFFFF"
                          fillOpacity="0.95"
                          stroke={isDest ? accent : '#E2E8F0'}
                          strokeWidth={isDest ? 1.5 : 1}
                        />
                        <text
                          x={loc.x}
                          y={loc.y + 27}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="700"
                          fill="#123B66"
                        >
                          {loc.name.length > 18 ? `${loc.name.slice(0, 17)}…` : loc.name}
                        </text>
                        <text
                          x={loc.x}
                          y={loc.y + 39}
                          textAnchor="middle"
                          fontSize="9"
                          fontFamily="JetBrains Mono, monospace"
                          fill={accent}
                          fontWeight="600"
                        >
                          {loc.code}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B]">
                <div className="flex flex-wrap items-center gap-4">
                  <span>● Start (Green)</span>
                  <span>● Destination (Blue / Red for Emergency)</span>
                  <span>┄ Suggested Route</span>
                </div>
                <span>Click any room on the map to set as destination.</span>
              </div>
            </div>
          </div>

          {/* Route Summary & Voice Navigation Panel */}
          {route && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#1769E0]">
                    {route.from.name} ({route.from.code}) → {route.to.name} ({route.to.code})
                  </p>
                  <h2 className="font-display text-lg font-bold text-[#123B66] mt-0.5">
                    Step-by-Step Directions · ~{route.estimated_walk_mins} min walk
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
                      className={`px-2 py-1 rounded font-semibold cursor-pointer ${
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
                      className={`px-2 py-1 rounded font-semibold cursor-pointer ${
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
                      <Volume2 className="w-3.5 h-3.5" />
                      Start Voice Navigation
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopVoice}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#DC4545] rounded-lg hover:bg-[#b93838] cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" />
                      Stop Voice
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label={muted ? 'Unmute voice' : 'Mute voice'}
                    className="p-2 rounded-lg border border-slate-300 text-[#123B66] hover:bg-slate-50 cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {!speechSupported && (
                <p className="text-xs text-[#92400E] bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-lg p-3">
                  Your browser does not support spoken Text-to-Speech. All turn-by-turn text directions remain visible below.
                </p>
              )}

              {/* Playback Stepper */}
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
                    <SkipBack className="w-3 h-3" /> Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => speakStep(currentStepIdx, false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-[#123B66] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Repeat
                  </button>
                  <button
                    type="button"
                    disabled={currentStepIdx >= route.steps.length - 1}
                    onClick={() => speakStep(Math.min(route.steps.length - 1, currentStepIdx + 1), false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-[#123B66] disabled:opacity-40 cursor-pointer"
                  >
                    Next <SkipForward className="w-3 h-3" />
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
                          {step.code} · Floor {step.floor_number === 0 ? 'Ground' : step.floor_number}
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
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <h2 className="font-display font-bold text-[#123B66] flex items-center gap-2">
              <Navigation className="w-4 h-4 text-[#1769E0]" />
              Hospital Locations
            </h2>
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search X-Ray, Pharmacy, Lift..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1769E0]"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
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

          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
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
                  className={`w-full text-left p-4 hover:bg-[#EAF3FF]/50 transition-colors cursor-pointer ${
                    selected ? 'bg-[#EAF3FF]/70' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#123B66] flex items-center gap-1.5">
                        <MapPin
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: categoryAccent(loc.category) }}
                        />
                        <span className="truncate">{loc.name}</span>
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5">{loc.description}</p>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-[#1769E0] shrink-0">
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
                No matching locations found. Try searching &ldquo;X-Ray&rdquo; or &ldquo;Pharmacy&rdquo;.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
