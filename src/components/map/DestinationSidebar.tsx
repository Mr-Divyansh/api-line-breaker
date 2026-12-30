import React, { useEffect, useState } from 'react';
import {
  Accessibility,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpDown,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Footprints,
  HeartPulse,
  MapPin,
  Navigation,
  Route,
  Siren,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  MAP_LOCATIONS,
  getBuildingShort,
  getFloorCode,
  getFloorLabel,
  type BuildingId,
  type CalculatedRoute,
  type FloorNumber,
  type MapLocation,
} from '../../data/hospitalMapData';

interface DestinationSidebarProps {
  selectedStartId: string;
  destination: MapLocation | null;
  route: CalculatedRoute | null;
  accessibleOnly: boolean;
  isNavigating: boolean;
  activeStepIndex: number;
  activeBuilding: BuildingId;
  activeFloor: FloorNumber;
  onChangeStart: (id: string) => void;
  onSwapEndpoints: () => void;
  onToggleAccessible: () => void;
  onClearRoute: () => void;
  onBackToSearch: () => void;
  onStartNavigation: () => void;
  onExitNavigation: () => void;
  onStepChange: (nextIndex: number) => void;
  onJumpFloor: (buildingId: BuildingId, floor: FloorNumber) => void;
}

export const DestinationSidebar: React.FC<DestinationSidebarProps> = ({
  selectedStartId,
  destination,
  route,
  accessibleOnly,
  isNavigating,
  activeStepIndex,
  activeBuilding,
  activeFloor,
  onChangeStart,
  onSwapEndpoints,
  onToggleAccessible,
  onClearRoute,
  onBackToSearch,
  onStartNavigation,
  onExitNavigation,
  onStepChange,
  onJumpFloor,
}) => {
  const [voiceLang, setVoiceLang] = useState<'en' | 'hi'>('en');
  const [voiceOn, setVoiceOn] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const speechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function';

  const commonStarts = MAP_LOCATIONS.filter(
    (l) => l.isCommonStart || l.id === selectedStartId,
  );

  // Web Speech API voice playback when user explicitly enables it in navigation mode
  useEffect(() => {
    if (!isNavigating || !voiceOn || !route) return;
    if (!speechSupported) {
      setVoiceOn(false);
      setVoiceNotice(
        voiceLang === 'hi'
          ? 'इस ब्राउज़र में वॉइस नेविगेशन उपलब्ध नहीं है।'
          : 'Voice guidance is not supported in this browser.',
      );
      return;
    }
    const safeIdx = Math.min(Math.max(0, activeStepIndex), route.steps.length - 1);
    const step = route.steps[safeIdx];
    if (!step) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(
        voiceLang === 'hi' ? step.textHi : step.textEn,
      );
      utterance.lang = voiceLang === 'hi' ? 'hi-IN' : 'en-IN';
      utterance.rate = 0.96;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech API optional fallback
    }
    return () => {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [isNavigating, voiceOn, voiceLang, activeStepIndex, route, speechSupported]);

  if (!destination) {
    return (
      <div className="flex h-full flex-col justify-between rounded-2xl border border-sky-100 bg-sky-50/40 p-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600">
            Hospital Navigation
          </p>
          <h3 className="mt-1.5 text-[18px] font-bold text-[#0F2B5B]">
            Select a Destination
          </h3>
          <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">
            Tap any room on the floor map, search a department or doctor above, or choose a quick starting point below.
          </p>

          <div className="mt-4">
            <label
              htmlFor="manual-start-empty"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Starting Point (Manual)
            </label>
            <select
              id="manual-start-empty"
              value={selectedStartId}
              onChange={(e) => onChangeStart(e.target.value)}
              className="w-full rounded-xl border border-sky-200 bg-white px-3 py-2 text-[13px] font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
            >
              {commonStarts.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.shortName} ({getBuildingShort(loc.buildingId)} · {getFloorCode(loc.floor)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="mt-5 rounded-xl border border-sky-100 bg-white px-3 py-2 text-[11px] text-slate-500">
          Manual prototype guidance only — no live indoor GPS tracking is used.
        </p>
      </div>
    );
  }

  // ===================== FOCUSED STEP-BY-STEP NAVIGATION MODE =====================
  if (isNavigating && route) {
    const safeStepIndex = Math.min(Math.max(0, activeStepIndex), route.steps.length - 1);
    const step = route.steps[safeStepIndex] ?? route.steps[0];
    const nextStep = route.steps[safeStepIndex + 1] ?? null;
    const progressPct = Math.round(
      ((safeStepIndex + 1) / route.steps.length) * 100,
    );

    const handleVoiceToggle = () => {
      if (!speechSupported) {
        setVoiceNotice(
          voiceLang === 'hi'
            ? 'इस ब्राउज़र में वॉइस नेविगेशन उपलब्ध नहीं है। नीचे लिखित निर्देश पढ़ें।'
            : 'Voice guidance is not supported in this browser. Follow the written steps below.',
        );
        return;
      }
      setVoiceNotice(null);
      setVoiceOn((v) => !v);
    };

    return (
      <div className="flex h-full flex-col justify-between rounded-2xl border border-blue-200 bg-gradient-to-b from-sky-50/70 to-white p-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wide text-white">
              <Navigation className="h-3 w-3" />
              {voiceLang === 'hi'
                ? `चरण ${safeStepIndex + 1} / ${route.steps.length}`
                : `Step ${safeStepIndex + 1} of ${route.steps.length}`}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setVoiceLang((l) => (l === 'en' ? 'hi' : 'en'));
                  setVoiceNotice(null);
                }}
                className="rounded-lg border border-sky-200 bg-white px-2 py-1 text-[10.5px] font-bold text-slate-700 hover:bg-sky-50 cursor-pointer"
                title="Switch voice and instruction language"
                aria-label="Switch instruction language between English and Hindi"
              >
                {voiceLang === 'hi' ? 'हिन्दी' : 'EN'}
              </button>
              <button
                type="button"
                onClick={handleVoiceToggle}
                aria-label={voiceOn ? 'Mute voice guidance' : 'Enable voice guidance'}
                aria-pressed={voiceOn}
                title={speechSupported ? 'Toggle voice guidance' : 'Voice guidance unavailable in this browser'}
                className={`rounded-lg border p-1.5 transition-colors cursor-pointer ${
                  !speechSupported
                    ? 'border-slate-200 bg-slate-100 text-slate-400'
                    : voiceOn
                      ? 'border-blue-500 bg-blue-600 text-white'
                      : 'border-sky-200 bg-white text-slate-600 hover:bg-sky-50'
                }`}
              >
                {voiceOn ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onExitNavigation}
                aria-label="Exit navigation"
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {voiceNotice && (
            <p
              role="status"
              className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800"
            >
              {voiceNotice}
            </p>
          )}

          {/* Progress Bar */}
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-sky-100">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Active Step Card */}
          <div className="mt-4 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-blue-600">
              <span>
                {getBuildingShort(step.buildingId)} · Floor {getFloorCode(step.floor)}
              </span>
              {step.distanceM > 0 && <span>~{step.distanceM} m</span>}
            </div>
            <p className="mt-2 text-[16px] font-bold leading-snug text-[#0F2B5B]">
              {voiceLang === 'hi' ? step.textHi : step.textEn}
            </p>
            {(step.buildingId !== activeBuilding || step.floor !== activeFloor) && (
              <button
                type="button"
                onClick={() => onJumpFloor(step.buildingId, step.floor)}
                className="mt-3 inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-blue-700 hover:bg-sky-100"
              >
                Show {getBuildingShort(step.buildingId)} Floor {getFloorCode(step.floor)} on map
              </button>
            )}
          </div>

          {/* Next Step Preview */}
          {nextStep && (
            <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5">
              <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400">
                Up Next
              </p>
              <p className="mt-0.5 text-[12.5px] font-medium text-slate-600">
                {voiceLang === 'hi' ? nextStep.textHi : nextStep.textEn}
              </p>
            </div>
          )}
        </div>

        <div className="mt-4 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={safeStepIndex === 0}
              onClick={() => onStepChange(Math.max(0, safeStepIndex - 1))}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-sky-200 bg-white px-3 py-2.5 text-[12.5px] font-semibold text-slate-700 transition-colors hover:bg-sky-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
              {voiceLang === 'hi' ? 'पिछला' : 'Previous'}
            </button>
            <button
              type="button"
              disabled={safeStepIndex >= route.steps.length - 1}
              onClick={() =>
                onStepChange(Math.min(route.steps.length - 1, safeStepIndex + 1))
              }
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#0F2B5B] px-3 py-2.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#173a78] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              {voiceLang === 'hi' ? 'अगला चरण' : 'Next Step'}
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={onExitNavigation}
            className="w-full rounded-xl border border-slate-200 bg-white py-2 text-[12px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 cursor-pointer"
          >
            {voiceLang === 'hi' ? 'नेविगेशन बंद करें' : 'Exit Navigation'}
          </button>
          <p className="text-center text-[10.5px] text-slate-400">
            {voiceLang === 'hi'
              ? 'मैनुअल चरण-दर-चरण मार्गदर्शन (लाइव GPS नहीं)'
              : 'Manual step-by-step guidance (no live indoor GPS)'}
          </p>
        </div>
      </div>
    );
  }

  // ===================== DEFAULT DESTINATION & STEPS PANEL =====================
  const isDestOtherFloor =
    destination.buildingId !== activeBuilding || destination.floor !== activeFloor;
  const isEmergency = destination.category === 'Emergency';

  return (
    <div className="flex h-full flex-col justify-between gap-4 pr-0 lg:pr-1">
      <div className="space-y-3.5">
        {/* Back to Search pill matching reference image */}
        <button
          type="button"
          onClick={onBackToSearch}
          className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1.5 text-[11.5px] font-semibold text-blue-700 transition-colors hover:bg-sky-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Search
        </button>

        {/* Destination Header */}
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              isEmergency ? 'bg-rose-100 text-rose-600' : 'bg-rose-50 text-rose-500'
            }`}
          >
            {isEmergency ? (
              <Siren className="h-5 w-5" />
            ) : destination.kind === 'cardiology' ? (
              <HeartPulse className="h-5 w-5" />
            ) : (
              <MapPin className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="text-[16.5px] font-bold leading-snug text-[#0F2B5B]">
              {destination.name}
            </h3>
            <p className="mt-0.5 text-[12px] text-slate-500">
              {destination.summary}
            </p>
          </div>
        </div>

        {/* Building / Floor / Room Metadata */}
        <div className="space-y-1.5 border-b border-slate-100 pb-3 text-[12.5px] text-slate-700">
          <div className="flex items-center gap-2">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>
              Building:{' '}
              <strong className="font-semibold text-slate-900">
                {getBuildingShort(destination.buildingId)}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>
              Floor:{' '}
              <strong className="font-semibold text-slate-900">
                {getFloorLabel(destination.floor)}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Route className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>
              Room:{' '}
              <strong className="font-semibold text-slate-900">
                {destination.roomNumber}
              </strong>
            </span>
          </div>
          {route && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 text-blue-700">
                <Clock className="h-3 w-3" />~{route.estimatedWalkMins} min walk
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
                ~{route.totalDistanceM} m
              </span>
              {route.usesLift && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-700">
                  <ArrowUpDown className="h-3 w-3" /> Lift
                </span>
              )}
              {route.usesStairs && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-amber-700">
                  <Footprints className="h-3 w-3" /> Stairs
                </span>
              )}
            </div>
          )}
        </div>

        {/* Manual Starting Point Selector + Swap + Step-Free Toggle */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="map-start-selector"
              className="text-[11px] font-semibold text-slate-500"
            >
              From (manual start)
            </label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onSwapEndpoints}
                title="Swap start and destination"
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-blue-600 hover:bg-sky-50"
              >
                <ArrowLeftRight className="h-3 w-3" />
                Swap
              </button>
              <button
                type="button"
                onClick={onClearRoute}
                title="Clear destination"
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>

          <select
            id="map-start-selector"
            value={selectedStartId}
            onChange={(e) => onChangeStart(e.target.value)}
            className="w-full rounded-xl border border-sky-200/90 bg-slate-50/60 px-2.5 py-1.5 text-[12px] font-medium text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            {commonStarts.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.shortName} · {getBuildingShort(loc.buildingId)} ({getFloorCode(loc.floor)})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onToggleAccessible}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              accessibleOnly
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Accessibility className="h-3.5 w-3.5" />
            Step-free route (Lift only): {accessibleOnly ? 'On' : 'Off'}
          </button>
        </div>

        {/* Multi-floor jump callout when destination isn't on currently viewed floor */}
        {isDestOtherFloor && (
          <button
            type="button"
            onClick={() => onJumpFloor(destination.buildingId, destination.floor)}
            className="flex w-full items-center justify-between rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-left text-[11.5px] font-semibold text-blue-700 transition-colors hover:bg-sky-100"
          >
            <span>
              View {getBuildingShort(destination.buildingId)} · Floor{' '}
              {getFloorCode(destination.floor)}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0" />
          </button>
        )}

        {/* Dynamic Numbered Navigation Steps */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#0F2B5B]">
              <Navigation className="h-3.5 w-3.5 text-blue-600" />
              Navigation Steps
            </div>
            <div className="inline-flex rounded-lg border border-sky-200 bg-sky-50 p-0.5 text-[10.5px] font-bold">
              <button
                type="button"
                onClick={() => setVoiceLang('en')}
                className={`rounded-md px-2 py-0.5 transition-colors cursor-pointer ${
                  voiceLang === 'en' ? 'bg-white text-[#0F2B5B] shadow-xs' : 'text-slate-500'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setVoiceLang('hi')}
                className={`rounded-md px-2 py-0.5 transition-colors cursor-pointer ${
                  voiceLang === 'hi' ? 'bg-white text-[#0F2B5B] shadow-xs' : 'text-slate-500'
                }`}
              >
                हिन्दी
              </button>
            </div>
          </div>
          {route ? (
            <ol className="max-h-[168px] space-y-2 overflow-y-auto overscroll-contain pr-1">
              {route.steps.map((step) => (
                <li
                  key={step.index}
                  className="flex items-start gap-2.5 text-[12.5px] leading-snug text-slate-700"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[10.5px] font-bold text-blue-700">
                    {step.index}
                  </span>
                  <span className="flex-1">{voiceLang === 'hi' ? step.textHi : step.textEn}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
              No route found between those rooms with the current filter.
            </p>
          )}
        </div>
      </div>

      {/* Primary Start Navigation CTA matching reference image */}
      <div className="space-y-1.5 pt-1">
        <button
          type="button"
          disabled={!route}
          onClick={onStartNavigation}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0F2B5B] px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-[0_8px_20px_rgba(15,43,91,0.2)] transition-all hover:bg-[#173a78] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Navigation className="h-4 w-4" />
          Start Navigation
        </button>
        <p className="text-center text-[10.5px] text-slate-400">
          Prototype layout · Manual guidance (no live GPS)
        </p>
      </div>
    </div>
  );
};
