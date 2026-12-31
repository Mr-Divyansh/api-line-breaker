import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  RotateCcw,
  Route,
  Siren,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  buildSpeechStepKey,
  getSpeechProsody,
  isSpeechSynthesisSupported,
  normalizeSpeechText,
  persistVoicePreference,
  readStoredVoicePreference,
  selectBestVoice,
  shouldSpeakInstruction,
  type VoiceGuidanceLang,
} from '../../lib/voiceGuidance';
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
  const [voiceLang, setVoiceLang] = useState<VoiceGuidanceLang>('en');
  // Defaults ON when no preference is stored; respects saved ON/OFF across reloads.
  const [voiceOn, setVoiceOn] = useState<boolean>(() => readStoredVoicePreference());
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const speechSupported = isSpeechSynthesisSupported();

  const lastSpokenKeyRef = useRef<string | null>(null);
  const justEnabledVoiceRef = useRef(false);
  const prevNavigatingRef = useRef(isNavigating);
  const routeKey = route ? `${route.from.id}->${route.to.id}:${accessibleOnly ? 'acc' : 'std'}` : '';

  const commonStarts = MAP_LOCATIONS.filter(
    (l) => l.isCommonStart || l.id === selectedStartId,
  );

  // Load native browser voices (Chrome populates them asynchronously via voiceschanged)
  useEffect(() => {
    if (!speechSupported) return;
    const synth = window.speechSynthesis;
    const syncVoices = () => {
      try {
        setAvailableVoices(synth.getVoices());
      } catch {
        setAvailableVoices([]);
      }
    };
    syncVoices();
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', syncVoices);
      return () => synth.removeEventListener('voiceschanged', syncVoices);
    }
    return undefined;
  }, [speechSupported]);

  const cancelSpeech = useCallback(() => {
    if (!speechSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cleanup errors
    }
  }, [speechSupported]);

  const speakText = useCallback(
    (rawText: string, lang: VoiceGuidanceLang) => {
      if (!speechSupported) return false;
      const cleanText = normalizeSpeechText(rawText, lang);
      if (!cleanText) return false;
      try {
        const synth = window.speechSynthesis;
        synth.cancel();
        const utterance = new SpeechSynthesisUtterance(cleanText);
        const prosody = getSpeechProsody(lang);
        const voices = availableVoices.length > 0 ? availableVoices : synth.getVoices();
        const bestVoice = selectBestVoice(voices, lang);
        if (bestVoice) {
          utterance.voice = bestVoice;
          utterance.lang = bestVoice.lang || prosody.langTag;
        } else {
          utterance.lang = prosody.langTag;
        }
        utterance.rate = prosody.rate;
        utterance.pitch = prosody.pitch;
        utterance.onerror = (event) => {
          // Ignore intentional cancellations triggered by step changes or mute toggles
          if (event.error === 'canceled' || event.error === 'interrupted') return;
          setVoiceNotice(
            lang === 'hi'
              ? 'ऑडियो चलाने में समस्या आई। कृपया नीचे लिखित निर्देश पढ़ें।'
              : 'Voice playback unavailable right now. Follow the written steps below.',
          );
        };
        synth.speak(utterance);
        return true;
      } catch {
        setVoiceNotice(
          lang === 'hi'
            ? 'इस ब्राउज़र में वॉइस नेविगेशन उपलब्ध नहीं है।'
            : 'Voice guidance is unavailable in this browser.',
        );
        return false;
      }
    },
    [availableVoices, speechSupported],
  );

  const handleVoiceToggle = useCallback(() => {
    if (!speechSupported) {
      setVoiceNotice(
        voiceLang === 'hi'
          ? 'इस ब्राउज़र में वॉइस नेविगेशन उपलब्ध नहीं है। नीचे लिखित निर्देश पढ़ें।'
          : 'Voice guidance is not supported in this browser. Follow the written steps below.',
      );
      return;
    }
    setVoiceNotice(null);
    setVoiceOn((prev) => {
      const next = !prev;
      persistVoicePreference(next);
      if (!next) {
        cancelSpeech();
        justEnabledVoiceRef.current = false;
      } else if (isNavigating && route) {
        // Do NOT replay the currently displayed old instruction immediately upon re-enabling.
        // Voice will naturally speak upcoming instructions.
        justEnabledVoiceRef.current = true;
        const safeIdx = Math.min(Math.max(0, activeStepIndex), route.steps.length - 1);
        lastSpokenKeyRef.current = buildSpeechStepKey(routeKey, safeIdx, voiceLang);
      }
      return next;
    });
  }, [activeStepIndex, cancelSpeech, isNavigating, route, routeKey, speechSupported, voiceLang]);

  // Reset tracking when exiting navigation mode and immediately cancel ongoing speech
  useEffect(() => {
    if (prevNavigatingRef.current && !isNavigating) {
      cancelSpeech();
      lastSpokenKeyRef.current = null;
      justEnabledVoiceRef.current = false;
    }
    prevNavigatingRef.current = isNavigating;
  }, [cancelSpeech, isNavigating]);

  // Cancel speech cleanly when component unmounts
  useEffect(() => {
    return () => {
      cancelSpeech();
    };
  }, [cancelSpeech]);

  // Speak active step naturally when navigating with voice enabled (deduplicated, no overlap)
  useEffect(() => {
    if (!isNavigating || !route) return;
    const safeIdx = Math.min(Math.max(0, activeStepIndex), route.steps.length - 1);
    const step = route.steps[safeIdx];
    if (!step) return;

    const nextKey = buildSpeechStepKey(routeKey, safeIdx, voiceLang);

    if (!voiceOn) {
      cancelSpeech();
      return;
    }

    if (!speechSupported) {
      setVoiceNotice(
        voiceLang === 'hi'
          ? 'इस ब्राउज़र में वॉइस नेविगेशन उपलब्ध नहीं है।'
          : 'Voice guidance is not supported in this browser.',
      );
      return;
    }

    const shouldSpeak = shouldSpeakInstruction({
      voiceEnabled: voiceOn,
      isNavigating,
      nextKey,
      lastSpokenKey: lastSpokenKeyRef.current,
      justEnabledVoice: justEnabledVoiceRef.current,
    });

    if (justEnabledVoiceRef.current) {
      justEnabledVoiceRef.current = false;
      lastSpokenKeyRef.current = nextKey;
      return;
    }

    if (!shouldSpeak) return;

    lastSpokenKeyRef.current = nextKey;
    setVoiceNotice(null);
    speakText(voiceLang === 'hi' ? step.textHi : step.textEn, voiceLang);
  }, [activeStepIndex, cancelSpeech, isNavigating, route, routeKey, speakText, speechSupported, voiceLang, voiceOn]);

  const handleRepeatStep = () => {
    if (!route || !speechSupported) return;
    const safeIdx = Math.min(Math.max(0, activeStepIndex), route.steps.length - 1);
    const step = route.steps[safeIdx];
    if (!step) return;
    setVoiceNotice(null);
    lastSpokenKeyRef.current = buildSpeechStepKey(routeKey, safeIdx, voiceLang);
    speakText(voiceLang === 'hi' ? step.textHi : step.textEn, voiceLang);
  };

  if (!destination) {
    return (
      <div className="flex h-full flex-col justify-between rounded-2xl border border-sky-100 dark:border-[#2B3B52] bg-sky-50/40 dark:bg-[#111C2E] p-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-blue-600 dark:text-[#6EA8FF]">
            Hospital Navigation
          </p>
          <h3 className="mt-1.5 text-[18px] font-bold text-[#0F2B5B] dark:text-[#F3F6FC]">
            Select a Destination
          </h3>
          <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600 dark:text-[#B7C4D8]">
            Tap any room on the floor map, search a department or doctor above, or choose a quick starting point below.
          </p>

          <div className="mt-4">
            <label
              htmlFor="manual-start-empty"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8B9BB2]"
            >
              Starting Point (Manual)
            </label>
            <select
              id="manual-start-empty"
              value={selectedStartId}
              onChange={(e) => onChangeStart(e.target.value)}
              className="w-full rounded-xl border border-sky-200 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] px-3 py-2 text-[13px] font-medium text-slate-800 dark:text-[#F3F6FC] focus:border-blue-500 dark:focus:border-[#55D6E8] focus:outline-none"
            >
              {commonStarts.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.shortName} ({getBuildingShort(loc.buildingId)} · {getFloorCode(loc.floor)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="mt-5 rounded-xl border border-sky-100 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] px-3 py-2 text-[11px] text-slate-500 dark:text-[#8B9BB2]">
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

    const voiceLabel = !speechSupported
      ? voiceLang === 'hi'
        ? 'वॉइस अनुपलब्ध'
        : 'Voice N/A'
      : voiceOn
        ? voiceLang === 'hi'
          ? 'वॉइस चालू'
          : 'Voice On'
        : voiceLang === 'hi'
          ? 'वॉइस बंद'
          : 'Voice Off';

    return (
      <div className="flex h-full flex-col justify-between rounded-2xl border border-blue-200 dark:border-[#2B3B52] bg-gradient-to-b from-sky-50/70 to-white dark:from-[#132238] dark:to-[#111C2E] p-4">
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
                className="rounded-lg border border-sky-200 dark:border-[#2B3B52] bg-white dark:bg-[#16243A] px-2 py-1 text-[10.5px] font-bold text-slate-700 dark:text-[#F3F6FC] hover:bg-sky-50 dark:hover:bg-[#183B68] cursor-pointer"
                title="Switch voice and instruction language"
                aria-label="Switch instruction language between English and Hindi"
              >
                {voiceLang === 'hi' ? 'हिन्दी' : 'EN'}
              </button>
              <button
                type="button"
                onClick={onExitNavigation}
                aria-label="Exit navigation"
                className="rounded-lg border border-slate-200 dark:border-[#2B3B52] bg-white dark:bg-[#16243A] p-1.5 text-slate-500 dark:text-[#8B9BB2] hover:bg-slate-50 dark:hover:bg-[#1C2D45] hover:text-slate-700 dark:hover:text-[#F3F6FC] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Dedicated Visible Voice Guidance ON/OFF Bar */}
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-sky-200/80 dark:border-[#2B3B52] bg-white dark:bg-[#0E192A] px-2.5 py-2">
            <button
              type="button"
              data-voice-toggle=""
              onClick={handleVoiceToggle}
              aria-label={voiceOn ? 'Turn voice guidance off' : 'Turn voice guidance on'}
              aria-pressed={voiceOn && speechSupported}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-bold transition-colors cursor-pointer ${
                !speechSupported
                  ? 'border-slate-200 dark:border-[#2B3B52] bg-slate-100 dark:bg-[#16243A] text-slate-400'
                  : voiceOn
                    ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'
                    : 'border-slate-300 dark:border-[#2B3B52] bg-slate-50 dark:bg-[#16243A] text-slate-700 dark:text-[#B7C4D8] hover:bg-slate-100 dark:hover:bg-[#1C2D45]'
              }`}
            >
              {voiceOn && speechSupported ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              <span>{voiceLabel}</span>
            </button>

            {speechSupported && (
              <button
                type="button"
                onClick={handleRepeatStep}
                aria-label={voiceLang === 'hi' ? 'निर्देश दोहराएँ' : 'Repeat current step'}
                title={voiceLang === 'hi' ? 'निर्देश दोहराएँ' : 'Repeat step aloud'}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-blue-600 dark:text-[#6EA8FF] hover:bg-sky-50 dark:hover:bg-[#183B68] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{voiceLang === 'hi' ? 'दोहराएँ' : 'Repeat'}</span>
              </button>
            )}
          </div>

          {voiceNotice && (
            <p
              role="status"
              className="mt-2.5 rounded-lg border border-amber-200 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:text-[#F6C66A]"
            >
              {voiceNotice}
            </p>
          )}

          {/* Progress Bar */}
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-sky-100 dark:bg-[#16243A]">
            <div
              className="h-full rounded-full bg-blue-600 dark:bg-[#55D6E8] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Active Step Card */}
          <div className="mt-4 rounded-2xl border border-blue-100 dark:border-[#2B3B52] bg-white dark:bg-[#16243A] p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-blue-600 dark:text-[#55D6E8]">
              <span>
                {getBuildingShort(step.buildingId)} · Floor {getFloorCode(step.floor)}
              </span>
              {step.distanceM > 0 && <span>~{step.distanceM} m</span>}
            </div>
            <p className="mt-2 text-[16px] font-bold leading-snug text-[#0F2B5B] dark:text-[#F3F6FC]">
              {voiceLang === 'hi' ? step.textHi : step.textEn}
            </p>
            {(step.buildingId !== activeBuilding || step.floor !== activeFloor) && (
              <button
                type="button"
                onClick={() => onJumpFloor(step.buildingId, step.floor)}
                className="mt-3 inline-flex items-center gap-1 rounded-lg bg-sky-50 dark:bg-[#183B68] px-2.5 py-1.5 text-[11.5px] font-semibold text-blue-700 dark:text-[#6EA8FF] hover:bg-sky-100 dark:hover:bg-[#1E4B84] cursor-pointer"
              >
                Show {getBuildingShort(step.buildingId)} Floor {getFloorCode(step.floor)} on map
              </button>
            )}
          </div>

          {/* Next Step Preview */}
          {nextStep && (
            <div className="mt-3 rounded-xl border border-slate-100 dark:border-[#2B3B52] bg-slate-50/80 dark:bg-[#0E192A] px-3 py-2.5">
              <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400 dark:text-[#8B9BB2]">
                Up Next
              </p>
              <p className="mt-0.5 text-[12.5px] font-medium text-slate-600 dark:text-[#B7C4D8]">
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
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-sky-200 dark:border-[#2B3B52] bg-white dark:bg-[#16243A] px-3 py-2.5 text-[12.5px] font-semibold text-slate-700 dark:text-[#F3F6FC] transition-colors hover:bg-sky-50 dark:hover:bg-[#1C2D45] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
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
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#0F2B5B] dark:bg-[#1677F2] px-3 py-2.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#173a78] dark:hover:bg-[#2585FF] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              {voiceLang === 'hi' ? 'अगला चरण' : 'Next Step'}
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={onExitNavigation}
            className="w-full rounded-xl border border-slate-200 dark:border-[#2B3B52] bg-white dark:bg-[#16243A] py-2 text-[12px] font-semibold text-slate-600 dark:text-[#B7C4D8] transition-colors hover:bg-slate-50 dark:hover:bg-[#1C2D45] cursor-pointer"
          >
            {voiceLang === 'hi' ? 'नेविगेशन बंद करें' : 'Exit Navigation'}
          </button>
          <p className="text-center text-[10.5px] text-slate-400 dark:text-[#8B9BB2]">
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
          className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 dark:bg-[#183B68] px-3 py-1.5 text-[11.5px] font-semibold text-blue-700 dark:text-[#6EA8FF] transition-colors hover:bg-sky-100 dark:hover:bg-[#1E4B84] cursor-pointer"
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
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              accessibleOnly
                ? 'border-emerald-300 dark:border-emerald-500/45 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-[#4FD1A5]'
                : 'border-slate-200 dark:border-[#2B3B52] bg-white dark:bg-[#16243A] text-slate-600 dark:text-[#B7C4D8] hover:bg-slate-50 dark:hover:bg-[#1C2D45]'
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
            <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#0F2B5B] dark:text-[#F3F6FC]">
              <Navigation className="h-3.5 w-3.5 text-blue-600 dark:text-[#55D6E8]" />
              Navigation Steps
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-voice-toggle=""
                onClick={handleVoiceToggle}
                aria-label={voiceOn ? 'Turn voice guidance off' : 'Turn voice guidance on'}
                aria-pressed={voiceOn && speechSupported}
                title={speechSupported ? 'Toggle voice guidance (saved across visits)' : 'Voice guidance unavailable in this browser'}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10.5px] font-bold transition-colors cursor-pointer ${
                  !speechSupported
                    ? 'border-slate-200 dark:border-[#2B3B52] bg-slate-100 dark:bg-[#16243A] text-slate-400'
                    : voiceOn
                      ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'
                      : 'border-sky-200 dark:border-[#2B3B52] bg-white dark:bg-[#16243A] text-slate-600 dark:text-[#8B9BB2] hover:bg-sky-50 dark:hover:bg-[#1C2D45]'
                }`}
              >
                {voiceOn && speechSupported ? (
                  <Volume2 className="h-3 w-3" />
                ) : (
                  <VolumeX className="h-3 w-3" />
                )}
                <span>{voiceOn && speechSupported ? (voiceLang === 'hi' ? 'चालू' : 'Voice On') : (voiceLang === 'hi' ? 'बंद' : 'Voice Off')}</span>
              </button>
              <div className="inline-flex rounded-lg border border-sky-200 dark:border-[#2B3B52] bg-sky-50 dark:bg-[#0E192A] p-0.5 text-[10.5px] font-bold">
                <button
                  type="button"
                  data-seg-tab=""
                  onClick={() => setVoiceLang('en')}
                  className={`rounded-md px-2 py-0.5 transition-colors cursor-pointer ${
                    voiceLang === 'en'
                      ? 'bg-white text-[#0F2B5B] dark:bg-[#1C2D45] dark:text-[#F3F6FC] shadow-xs'
                      : 'text-slate-500 dark:text-[#8B9BB2]'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  data-seg-tab=""
                  onClick={() => setVoiceLang('hi')}
                  className={`rounded-md px-2 py-0.5 transition-colors cursor-pointer ${
                    voiceLang === 'hi'
                      ? 'bg-white text-[#0F2B5B] dark:bg-[#1C2D45] dark:text-[#F3F6FC] shadow-xs'
                      : 'text-slate-500 dark:text-[#8B9BB2]'
                  }`}
                >
                  हिन्दी
                </button>
              </div>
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
