import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  Building2,
  Check,
  Clock,
  Filter,
  Layers,
  List,
  MapPin,
  PhoneCall,
  QrCode,
  ShieldAlert,
  Siren,
  X,
} from 'lucide-react';
import hospitalBannerImg from '../assets/images/findplace_hospital_banner_1798231565913.jpg';
import {
  BUILDINGS,
  DEFAULT_DEST_ID,
  DEFAULT_START_ID,
  FLOOR_META,
  calculateIndoorRoute,
  getLocationById,
  resolveLocationId,
  type BuildingId,
  type FloorNumber,
  type MapFilterMode,
  type MapLocation,
} from '../data/hospitalMapData';
import { MapSearchBar } from './map/MapSearchBar';
import { HospitalMapSvg } from './map/HospitalMapSvg';
import { DestinationSidebar } from './map/DestinationSidebar';
import { MapLegendBar } from './map/MapLegendBar';
import { ExploreDepartmentsSection } from './find-place/ExploreDepartmentsSection';
import { FindDoctorsSection } from './find-place/FindDoctorsSection';
import { HospitalFacilitiesSection } from './find-place/HospitalFacilitiesSection';
import type { AppView } from '../lib/format';

interface FindPlaceViewProps {
  initialFromCode?: string | null;
  initialToCode?: string | null;
  onNavigate?: (view: AppView) => void;
}

const FILTER_OPTIONS: Array<{ id: MapFilterMode; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'departments', label: 'Departments' },
  { id: 'facilities', label: 'Facilities' },
  { id: 'emergency', label: 'Emergency' },
  { id: 'doctors', label: 'Doctors' },
];

export const FindPlaceView: React.FC<FindPlaceViewProps> = ({
  initialFromCode,
  initialToCode,
  onNavigate,
}) => {
  const resolvedInitFrom = resolveLocationId(initialFromCode) ?? DEFAULT_START_ID;
  const resolvedInitTo = resolveLocationId(initialToCode) ?? DEFAULT_DEST_ID;
  const initDestLoc = getLocationById(resolvedInitTo);

  const [activeBuilding, setActiveBuilding] = useState<BuildingId>(
    initDestLoc?.buildingId ?? 'block-a',
  );
  const [activeFloor, setActiveFloor] = useState<FloorNumber>(
    initDestLoc?.floor ?? 1,
  );
  const [selectedStartId, setSelectedStartId] = useState<string>(resolvedInitFrom);
  const [selectedDestId, setSelectedDestId] = useState<string | null>(resolvedInitTo);
  const [filterMode, setFilterMode] = useState<MapFilterMode>('all');
  const [showFiltersRow, setShowFiltersRow] = useState(false);
  const [showAllLabels, setShowAllLabels] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [fitRouteTrigger, setFitRouteTrigger] = useState(0);
  const [showCallModal, setShowCallModal] = useState(false);
  const [bannerFailed, setBannerFailed] = useState(false);

  const mapSectionRef = useRef<HTMLDivElement>(null);

  // Sync deep-linked routes when arriving from RegisterToken, TrackToken or EmergencyView
  useEffect(() => {
    const nextFrom = resolveLocationId(initialFromCode);
    const nextTo = resolveLocationId(initialToCode);
    if (nextFrom) setSelectedStartId(nextFrom);
    if (nextTo) {
      setSelectedDestId(nextTo);
      const loc = getLocationById(nextTo);
      if (loc) {
        setActiveBuilding(loc.buildingId);
        setActiveFloor(loc.floor);
      }
      setIsNavigating(false);
      setActiveStepIndex(0);
    }
  }, [initialFromCode, initialToCode]);

  useEffect(() => {
    if (!showCallModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCallModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCallModal]);

  const destination = useMemo(
    () => (selectedDestId ? getLocationById(selectedDestId) ?? null : null),
    [selectedDestId],
  );

  const route = useMemo(() => {
    if (!selectedDestId) return null;
    return calculateIndoorRoute(selectedStartId, selectedDestId, {
      accessibleOnly,
    });
  }, [selectedStartId, selectedDestId, accessibleOnly]);

  const scrollToMap = () => {
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const focusLocationOnMap = (locationId: string, shouldScroll = false) => {
    const loc = getLocationById(locationId);
    if (!loc) return;
    setSelectedDestId(loc.id);
    setActiveBuilding(loc.buildingId);
    setActiveFloor(loc.floor);
    setIsNavigating(false);
    setActiveStepIndex(0);
    setSearchQuery('');
    if (shouldScroll) scrollToMap();
  };

  const handleRoomClick = (loc: MapLocation) => {
    setSelectedDestId(loc.id);
    setIsNavigating(false);
    setActiveStepIndex(0);
  };

  const handleJumpFloor = (buildingId: BuildingId, floor: FloorNumber) => {
    setActiveBuilding(buildingId);
    setActiveFloor(floor);
  };

  const handleSwapEndpoints = () => {
    if (!selectedDestId) return;
    const prevStart = selectedStartId;
    setSelectedStartId(selectedDestId);
    setSelectedDestId(prevStart);
    const newDest = getLocationById(prevStart);
    if (newDest) {
      setActiveBuilding(newDest.buildingId);
      setActiveFloor(newDest.floor);
    }
    setActiveStepIndex(0);
  };

  const handleResetMap = () => {
    setActiveBuilding('block-a');
    setActiveFloor(1);
    setSelectedStartId(DEFAULT_START_ID);
    setSelectedDestId(DEFAULT_DEST_ID);
    setFilterMode('all');
    setSearchQuery('');
    setAccessibleOnly(false);
    setIsNavigating(false);
    setActiveStepIndex(0);
    setResetTrigger((n) => n + 1);
  };

  const handleStartNavigation = () => {
    if (!route) return;
    setIsNavigating(true);
    setActiveStepIndex(0);
    const firstStep = route.steps[0];
    if (firstStep) {
      setActiveBuilding(firstStep.buildingId);
      setActiveFloor(firstStep.floor);
    }
    setFitRouteTrigger((n) => n + 1);
  };

  const handleStepChange = (nextIndex: number) => {
    setActiveStepIndex(nextIndex);
    const step = route?.steps[nextIndex];
    if (step) {
      setActiveBuilding(step.buildingId);
      setActiveFloor(step.floor);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#EAF3FF] via-[#F5F9FF] to-[#EEF4FC] text-slate-800">
      {/* ===================== COMPACT HEADER BANNER ===================== */}
      <section className="alb-findplace-banner relative overflow-hidden border-b border-sky-100/80 bg-[#E3F0FF] pb-14 pt-10 sm:pt-12 lg:pb-16">
        {!bannerFailed && (
          <img
            src={hospitalBannerImg}
            alt="Modern hospital glass exterior"
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="pointer-events-none absolute inset-y-0 right-0 h-full w-full object-cover object-right opacity-85 lg:w-[68%]"
          />
        )}
        {/* Smooth gradient scrim so heading reads sharply in both Light and Dark modes */}
        <div
          className="alb-findplace-banner-scrim pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(227,240,255,0.99) 0%, rgba(227,240,255,0.95) 36%, rgba(227,240,255,0.58) 62%, rgba(227,240,255,0.08) 100%)',
          }}
        />
        <div className="alb-findplace-banner-fade pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#EAF3FF] to-transparent" />

        <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-300/80 dark:border-[#55D6E8]/35 bg-white/90 dark:bg-[#111C2E]/90 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-blue-700 dark:text-[#55D6E8]">
              <MapPin className="h-3 w-3 text-blue-600 dark:text-[#55D6E8]" />
              Hospital Navigation
            </span>
            <h1 className="mt-3 text-[30px] font-extrabold leading-[1.1] tracking-tight text-[#071D44] dark:text-[#F3F6FC] sm:text-[40px] lg:text-[44px]">
              Find Your Way Around the{' '}
              <span className="text-[#1677F2] dark:text-[#6EA8FF]">Hospital.</span>
            </h1>
            <p className="mt-2.5 text-[14.5px] font-medium text-slate-700 dark:text-[#B7C4D8] sm:text-[16px]">
              Locate departments, doctors and facilities with ease.
            </p>
          </div>
        </div>
      </section>

      {/* ===================== INTERACTIVE HOSPITAL MAP WORKSPACE ===================== */}
      <section
        ref={mapSectionRef}
        className="relative z-20 mx-auto -mt-9 scroll-mt-24 max-w-[1280px] px-4 sm:px-6 lg:px-8"
      >
        <div className="rounded-3xl border border-white dark:border-[#2B3B52] bg-white dark:bg-[#111C2E] p-3.5 shadow-[0_18px_50px_rgba(15,43,91,0.1)] dark:shadow-[0_18px_50px_rgba(0,0,0,0.4)] sm:p-5">
          {/* Top Unified Controls Bar (Floor + Building + Search + Filter) */}
          <div className="flex flex-col gap-3 border-b border-sky-100/90 dark:border-[#2B3B52] pb-3.5">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              {/* Floor & Building Selectors */}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                {/* Floor Segmented Switcher */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 pr-1 text-[12px] font-bold text-[#0F2B5B] dark:text-[#F3F6FC]">
                    <Layers className="h-3.5 w-3.5 text-blue-600 dark:text-[#55D6E8]" />
                    Select Floor:
                  </span>
                  <div className="inline-flex rounded-xl border border-sky-200/80 dark:border-[#2B3B52] bg-sky-50/55 dark:bg-[#0E192A] p-0.5">
                    {([0, 1, 2] as FloorNumber[]).map((f) => {
                      const active = activeFloor === f;
                      return (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setActiveFloor(f)}
                          className={`relative flex flex-col items-center justify-center rounded-lg px-3 py-1.5 text-center transition-all sm:min-w-[82px] cursor-pointer ${
                            active
                              ? 'bg-[#DCEBFF] dark:bg-[#183B68] text-[#0F2B5B] dark:text-[#F3F6FC] shadow-sm ring-1 ring-blue-300 dark:ring-[#55D6E8]/60'
                              : 'text-slate-600 dark:text-[#B7C4D8] hover:bg-white/75 dark:hover:bg-[#16243A]'
                          }`}
                        >
                          {active && (
                            <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 dark:bg-[#55D6E8] text-white dark:text-[#0B1220] shadow-sm">
                              <Check className="h-2.5 w-2.5" strokeWidth={3} />
                            </span>
                          )}
                          <span className="text-[12.5px] font-extrabold leading-none">
                            {FLOOR_META[f].code}
                          </span>
                          <span className="mt-0.5 text-[10px] font-semibold leading-none text-slate-600 dark:text-[#B7C4D8]">
                            {FLOOR_META[f].shortLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Building Switcher */}
                <div className="flex items-center gap-1.5 sm:border-l sm:border-sky-100 dark:sm:border-[#2B3B52] sm:pl-3">
                  <span className="inline-flex items-center gap-1 text-[12px] font-bold text-[#0F2B5B] dark:text-[#F3F6FC]">
                    <Building2 className="h-3.5 w-3.5 text-blue-600 dark:text-[#55D6E8]" />
                    Building:
                  </span>
                  <div className="inline-flex rounded-xl border border-sky-200/80 dark:border-[#2B3B52] bg-sky-50/55 dark:bg-[#0E192A] p-0.5">
                    {BUILDINGS.map((b) => {
                      const active = activeBuilding === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setActiveBuilding(b.id)}
                          className={`rounded-lg px-3 py-1.5 text-[12px] font-bold transition-all cursor-pointer ${
                            active
                              ? 'bg-[#4C95F7] dark:bg-[#1677F2] text-white shadow-sm'
                              : 'text-slate-600 dark:text-[#B7C4D8] hover:bg-white/80 dark:hover:bg-[#16243A]'
                          }`}
                        >
                          {b.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Search + Show All + Filter Trigger */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <MapSearchBar
                  query={searchQuery}
                  onQueryChange={setSearchQuery}
                  onSelectLocation={(id) => focusLocationOnMap(id)}
                  onSelectDoctor={(_, locId) => focusLocationOnMap(locId)}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAllLabels((v) => !v);
                      setFilterMode('all');
                    }}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-semibold transition-colors cursor-pointer ${
                      showAllLabels && filterMode === 'all'
                        ? 'border-blue-200 dark:border-[#55D6E8]/40 bg-sky-50 dark:bg-[#183B68] text-blue-700 dark:text-[#55D6E8]'
                        : 'border-sky-200 dark:border-[#2B3B52] bg-white dark:bg-[#16243A] text-slate-700 dark:text-[#B7C4D8] hover:bg-sky-50 dark:hover:bg-[#1C2D45]'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    Show All
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFiltersRow((v) => !v)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-semibold transition-colors cursor-pointer ${
                      showFiltersRow || filterMode !== 'all'
                        ? 'border-blue-300 dark:border-[#1677F2] bg-blue-600 text-white'
                        : 'border-sky-200 dark:border-[#2B3B52] bg-white dark:bg-[#16243A] text-slate-700 dark:text-[#B7C4D8] hover:bg-sky-50 dark:hover:bg-[#1C2D45]'
                    }`}
                  >
                    <Filter className="h-3.5 w-3.5" />
                    Filters
                  </button>
                </div>
              </div>
            </div>

            {/* Category Filter Strip */}
            {showFiltersRow && (
              <div className="flex flex-wrap items-center gap-2 border-t border-sky-50 dark:border-[#2B3B52] pt-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400 dark:text-[#8B9BB2]">
                  Highlight:
                </span>
                {FILTER_OPTIONS.map((opt) => {
                  const active = filterMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFilterMode(opt.id)}
                      className={`rounded-full border px-3 py-1 text-[11.5px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? opt.id === 'emergency'
                            ? 'border-rose-500 bg-rose-600 text-white'
                            : 'border-blue-600 bg-blue-600 text-white'
                          : 'border-sky-200 dark:border-[#2B3B52] bg-white dark:bg-[#16243A] text-slate-600 dark:text-[#B7C4D8] hover:bg-sky-50 dark:hover:bg-[#1C2D45]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Workspace Grid: Map FIRST on mobile, Sidebar Left + Map Right on Desktop */}
          <div className="mt-4 flex flex-col-reverse gap-4 lg:grid lg:grid-cols-[296px_1fr] lg:items-stretch xl:grid-cols-[314px_1fr]">
            <DestinationSidebar
              selectedStartId={selectedStartId}
              destination={destination}
              route={route}
              accessibleOnly={accessibleOnly}
              isNavigating={isNavigating}
              activeStepIndex={activeStepIndex}
              activeBuilding={activeBuilding}
              activeFloor={activeFloor}
              onChangeStart={(id) => {
                setSelectedStartId(id);
                setActiveStepIndex(0);
              }}
              onSwapEndpoints={handleSwapEndpoints}
              onToggleAccessible={() => setAccessibleOnly((v) => !v)}
              onClearRoute={() => {
                setSelectedDestId(null);
                setIsNavigating(false);
                setActiveStepIndex(0);
              }}
              onBackToSearch={() => {
                setSelectedDestId(null);
                setIsNavigating(false);
                setSearchQuery('');
              }}
              onStartNavigation={handleStartNavigation}
              onExitNavigation={() => setIsNavigating(false)}
              onStepChange={handleStepChange}
              onJumpFloor={handleJumpFloor}
            />

            <HospitalMapSvg
              activeBuilding={activeBuilding}
              activeFloor={activeFloor}
              filterMode={filterMode}
              selectedStartId={selectedStartId}
              selectedDestId={selectedDestId}
              route={route}
              showAllLabels={showAllLabels}
              onSelectRoom={handleRoomClick}
              onJumpFloor={handleJumpFloor}
              resetTrigger={resetTrigger}
              fitRouteTrigger={fitRouteTrigger}
            />
          </div>

          {/* Bottom Map Legend + Reset Map Bar */}
          <div className="mt-3.5">
            <MapLegendBar onResetMap={handleResetMap} />
          </div>
        </div>
      </section>

      {/* ===================== EXPLORE OUR DEPARTMENTS ===================== */}
      <ExploreDepartmentsSection
        onViewLocation={(locId) => focusLocationOnMap(locId, true)}
      />

      {/* ===================== FIND DOCTORS ===================== */}
      <FindDoctorsSection
        onViewLocation={(locId) => focusLocationOnMap(locId, true)}
      />

      {/* ===================== HOSPITAL FACILITIES ===================== */}
      <HospitalFacilitiesSection
        onViewLocation={(locId) => focusLocationOnMap(locId, true)}
      />

      {/* ===================== EMERGENCY ASSISTANCE ===================== */}
      <section className="mx-auto max-w-[1280px] px-4 pb-12 pt-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-5 rounded-3xl border border-rose-200/80 bg-gradient-to-r from-[#FFF1F3] via-white to-[#FFF5F6] p-6 shadow-[0_10px_28px_rgba(225,29,72,0.08)] sm:flex-row sm:items-center sm:p-7">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-600 text-white shadow-md shadow-rose-500/25">
              <Siren className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-rose-600">
                24/7 Urgent Care
              </p>
              <h2 className="mt-1 text-[22px] font-extrabold text-[#0F2B5B]">
                Need Emergency Assistance?
              </h2>
              <p className="mt-1 max-w-xl text-[13.5px] text-slate-600">
                For severe chest pain, breathing difficulty, trauma, or urgent emergencies, call emergency services immediately or head straight to the Emergency Room (Block A, Ground Floor).
              </p>
            </div>
          </div>

          <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-auto sm:flex-row">
            <button
              type="button"
              onClick={() => focusLocationOnMap('a-g-emergency', true)}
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

      {/* ===================== DEEP BLUE CAPABILITY STRIP (mirrors reference image) ===================== */}
      <section className="relative overflow-hidden bg-gradient-to-r from-[#072B6B] via-[#0B4DA2] to-[#082D6F] py-5 text-white">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-4 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-white/20 lg:px-8">
          <div className="flex items-center gap-3 lg:pr-5">
            <QrCode className="h-6 w-6 shrink-0 text-sky-300" />
            <div>
              <p className="text-[13px] font-bold">QR-Based Registration</p>
              <p className="text-[11.5px] text-sky-100/85">Quick and hassle-free check-in.</p>
            </div>
          </div>
          <div className="flex items-center gap-3 lg:px-5">
            <Clock className="h-6 w-6 shrink-0 text-sky-300" />
            <div>
              <p className="text-[13px] font-bold">Live Queue Tracking</p>
              <p className="text-[11.5px] text-sky-100/85">Monitor your token position.</p>
            </div>
          </div>
          <div className="flex items-center gap-3 lg:px-5">
            <Bell className="h-6 w-6 shrink-0 text-sky-300" />
            <div>
              <p className="text-[13px] font-bold">Step-by-Step Guidance</p>
              <p className="text-[11.5px] text-sky-100/85">Clear corridor directions.</p>
            </div>
          </div>
          <div className="flex items-center gap-3 lg:pl-5">
            <MapPin className="h-6 w-6 shrink-0 text-sky-300" />
            <div>
              <p className="text-[13px] font-bold">Department Navigation</p>
              <p className="text-[11.5px] text-sky-100/85">Find your way easily.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ===================== FOOTER ===================== */}
      <footer className="bg-[#06183A] py-10 text-slate-300">
        <div className="mx-auto flex max-w-[1280px] flex-col justify-between gap-8 px-4 sm:px-6 md:flex-row lg:px-8">
          <div className="max-w-sm">
            <div className="flex items-center gap-2 text-white">
              <Activity className="h-5 w-5 text-sky-400" />
              <span className="text-[16px] font-bold">API Line Breaker</span>
            </div>
            <p className="mt-2.5 text-[12.5px] leading-relaxed text-slate-400">
              Smart Hospital Queue Management and interactive indoor wayfinding prototype. Sample floor maps, rooms, and doctor records are shown for demonstration.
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
                    onClick={scrollToMap}
                    className="hover:text-white"
                  >
                    Find Place
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('track')}
                    className="hover:text-white"
                  >
                    Track Token
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <p className="font-bold text-white">Patient Tools</p>
              <ul className="mt-2.5 space-y-2 text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('register')}
                    className="hover:text-white"
                  >
                    Get a Token
                  </button>
                </li>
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
              <p className="font-bold text-white">Data Notice</p>
              <p className="mt-2.5 text-[12px] leading-relaxed text-slate-400">
                Prototype layout only. Always follow physical hospital signage during an actual visit.
              </p>
            </div>
          </div>
        </div>
        <div className="mx-auto mt-8 max-w-[1280px] border-t border-white/10 px-4 pt-5 text-center text-[11.5px] text-slate-400 sm:px-6 lg:px-8">
          © {new Date().getFullYear()} API Line Breaker · Smart Hospital Prototype
        </div>
      </footer>

      {/* ===================== CALL 112 CONFIRMATION DIALOG ===================== */}
      {showCallModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="call-112-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCallModal(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-[#2B3B52] bg-white dark:bg-[#1C2D45] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-[#FF7777]">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <button
                type="button"
                onClick={() => setShowCallModal(false)}
                aria-label="Close confirmation"
                className="rounded-lg p-1 text-slate-400 dark:text-[#8B9BB2] hover:bg-slate-100 dark:hover:bg-[#16243A] hover:text-slate-600 dark:hover:text-[#F3F6FC] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <h3 id="call-112-title" className="mt-4 text-[18px] font-bold text-[#0F2B5B] dark:text-[#F3F6FC]">
              Call Emergency Services (112)?
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600 dark:text-[#B7C4D8]">
              This will open your device phone dialer for national emergency helpline <strong>112</strong>. Continue only if you need urgent assistance.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowCallModal(false)}
                className="rounded-full border border-slate-200 dark:border-[#2B3B52] px-4 py-2 text-[12.5px] font-semibold text-slate-600 dark:text-[#B7C4D8] hover:bg-slate-50 dark:hover:bg-[#16243A] cursor-pointer"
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
    </div>
  );
};
