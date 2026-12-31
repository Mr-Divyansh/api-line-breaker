export type VoiceGuidanceLang = 'en' | 'hi';

export const VOICE_STORAGE_KEY = 'alb_map_voice_enabled';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SpeechVoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
  voiceURI?: string;
}

/**
 * Reads the persisted voice guidance preference.
 * Defaults to ON (true) only when no preference has been saved yet.
 */
export function readStoredVoicePreference(storage?: StorageLike | null): boolean {
  try {
    const store = storage !== undefined ? storage : typeof window !== 'undefined' ? window.localStorage : null;
    if (!store) return true;
    const raw = store.getItem(VOICE_STORAGE_KEY);
    if (raw === null || raw === '') return true;
    if (raw === 'false' || raw === '0') return false;
    if (raw === 'true' || raw === '1') return true;
    return true;
  } catch {
    return true;
  }
}

/**
 * Persists the user's manual voice guidance toggle choice.
 */
export function persistVoicePreference(enabled: boolean, storage?: StorageLike | null): void {
  try {
    const store = storage !== undefined ? storage : typeof window !== 'undefined' ? window.localStorage : null;
    if (!store) return;
    store.setItem(VOICE_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota or private browsing errors gracefully.
  }
}

const LOW_QUALITY_VOICE_PATTERNS = [
  /espeak/i,
  /compact/i,
  /novelty/i,
  /whisper/i,
  /zarvox/i,
  /trinoids/i,
  /boing/i,
  /bubbles/i,
  /bad news/i,
  /good news/i,
  /albert/i,
  /fred/i,
  /ralph/i,
  /bahh/i,
  /bells/i,
  /cellos/i,
  /deranged/i,
  /hysterical/i,
  /jester/i,
  /organ/i,
  /superstar/i,
  /wobble/i,
];

const HIGH_QUALITY_VOICE_PATTERNS = [
  /natural/i,
  /neural/i,
  /online/i,
  /enhanced/i,
  /premium/i,
  /google/i,
  /microsoft.*(neerja|prabhat|swara|madhur|aria|jenny|guy|sonia|libby|samantha)/i,
  /microsoft/i,
  /samantha/i,
  /veena/i,
  /rishi/i,
  /lekha/i,
  /karen/i,
  /moira/i,
  /tessa/i,
  /daniel/i,
  /serena/i,
  /ava/i,
  /allison/i,
  /susan/i,
];

function normalizeLangTag(lang: string): string {
  return (lang || '').trim().toLowerCase().replace(/_/g, '-');
}

export function scoreVoice<T extends SpeechVoiceLike>(voice: T, targetLang: VoiceGuidanceLang): number {
  const lang = normalizeLangTag(voice.lang);
  const name = voice.name || '';
  let score = 0;

  if (targetLang === 'hi') {
    if (lang === 'hi-in') score += 120;
    else if (lang.startsWith('hi-')) score += 95;
    else if (lang === 'hi') score += 85;
    else if (lang === 'en-in') score += 15; // gentle fallback only if no Hindi voice exists
    else return -1000;
  } else {
    if (lang === 'en-in') score += 120;
    else if (lang === 'en-gb') score += 100;
    else if (lang === 'en-us') score += 95;
    else if (lang.startsWith('en-')) score += 80;
    else if (lang === 'en') score += 75;
    else return -1000;
  }

  for (const pattern of LOW_QUALITY_VOICE_PATTERNS) {
    if (pattern.test(name)) {
      score -= 80;
      break;
    }
  }

  for (let i = 0; i < HIGH_QUALITY_VOICE_PATTERNS.length; i++) {
    if (HIGH_QUALITY_VOICE_PATTERNS[i].test(name)) {
      score += Math.max(8, 36 - i * 2);
      break;
    }
  }

  if (voice.localService) {
    score += 4;
  }

  if (voice.default && lang.startsWith(targetLang)) {
    score += 6;
  }

  // Prefer clear Indian-English or natural female/neutral voices when tied
  if (targetLang === 'en' && /(neerja|veena|samantha|ava|aria|jenny|libby|google uk english female|google us english)/i.test(name)) {
    score += 12;
  }
  if (targetLang === 'hi' && /(swara|lekha|google हिन्दी|google hindi)/i.test(name)) {
    score += 12;
  }

  return score;
}

/**
 * Picks the clearest available native SpeechSynthesisVoice for the requested language.
 * Never returns a mismatched language unless no voice matches at all (returns null so browser uses default).
 */
export function selectBestVoice<T extends SpeechVoiceLike>(
  voices: readonly T[],
  targetLang: VoiceGuidanceLang
): T | null {
  if (!voices || voices.length === 0) return null;

  let best: T | null = null;
  let bestScore = -999;

  for (const voice of voices) {
    const score = scoreVoice(voice, targetLang);
    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }

  if (best && bestScore >= 0) return best;
  return null;
}

/**
 * Returns comfortable, natural-sounding speech rate and pitch for hospital navigation.
 */
export function getSpeechProsody(lang: VoiceGuidanceLang): { rate: number; pitch: number; langTag: string } {
  if (lang === 'hi') {
    return { rate: 0.92, pitch: 1.0, langTag: 'hi-IN' };
  }
  return { rate: 0.95, pitch: 1.0, langTag: 'en-IN' };
}

/**
 * Normalizes hospital abbreviations, units, and floor codes so browser TTS pronounces them smoothly.
 */
export function normalizeSpeechText(text: string, lang: VoiceGuidanceLang): string {
  let out = (text || '').trim().replace(/\s+/g, ' ');
  if (!out) return '';

  // Remove arrow/symbol artifacts that some voices read literally
  out = out
    .replace(/\s*→\s*/g, lang === 'hi' ? ' से ' : ' to ')
    .replace(/\s*•\s*/g, ', ')
    .replace(/\s*\|\s*/g, ', ')
    .replace(/[·–—]/g, ', ');

  if (lang === 'hi') {
    out = out
      .replace(/(\d+)\s*m\b/gi, '$1 मीटर')
      .replace(/\bOPD\b/g, 'ओपीडी')
      .replace(/\bICU\b/g, 'आईसीयू')
      .replace(/\bER\b/g, 'इमरजेंसी')
      .replace(/\bECG\b/g, 'ईसीजी')
      .replace(/\bENT\b/g, 'ईएनटी')
      .replace(/\bCT\b/g, 'सीटी');
  } else {
    out = out
      .replace(/(\d+)\s*m\b/gi, '$1 meters')
      .replace(/\bG-(\d+)\b/g, 'G $1')
      .replace(/\bOPD\b/g, 'O P D')
      .replace(/\bER\b/g, 'Emergency')
      .replace(/\bENT\b/g, 'E N T')
      .replace(/\bECG\b/g, 'E C G')
      .replace(/\bICU\b/g, 'I C U');
  }

  return out.replace(/,\s*,+/g, ',').replace(/\s+/g, ' ').trim();
}

/**
 * Builds a deterministic deduplication key for a spoken instruction so the same step
 * is never repeated unnecessarily during re-renders.
 */
export function buildSpeechStepKey(routeKey: string, stepIndex: number, lang: VoiceGuidanceLang): string {
  return `${routeKey}::${stepIndex}::${lang}`;
}

/**
 * Determines whether a new instruction should be spoken given the current toggle state,
 * navigation state, and the previously spoken step key.
 */
export function shouldSpeakInstruction(params: {
  voiceEnabled: boolean;
  isNavigating: boolean;
  nextKey: string;
  lastSpokenKey: string | null;
  justEnabledVoice: boolean;
}): boolean {
  if (!params.voiceEnabled || !params.isNavigating || !params.nextKey) return false;
  // Do NOT replay an old/current instruction just because the user toggled voice back ON.
  if (params.justEnabledVoice) return false;
  if (params.nextKey === params.lastSpokenKey) return false;
  return true;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined';
}
