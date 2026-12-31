import assert from 'node:assert/strict';
import test from 'node:test';
import {
  VOICE_STORAGE_KEY,
  buildSpeechStepKey,
  getSpeechProsody,
  normalizeSpeechText,
  persistVoicePreference,
  readStoredVoicePreference,
  selectBestVoice,
  shouldSpeakInstruction,
  type SpeechVoiceLike,
  type StorageLike,
} from '../src/lib/voiceGuidance.ts';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key)! : null),
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

test('voice guidance defaults ON when no preference is stored', () => {
  const storage = createMemoryStorage();
  assert.equal(readStoredVoicePreference(storage), true);
});

test('voice guidance persists OFF and ON choices across reloads', () => {
  const storage = createMemoryStorage();
  persistVoicePreference(false, storage);
  assert.equal(storage.getItem(VOICE_STORAGE_KEY), 'false');
  assert.equal(readStoredVoicePreference(storage), false);

  persistVoicePreference(true, storage);
  assert.equal(storage.getItem(VOICE_STORAGE_KEY), 'true');
  assert.equal(readStoredVoicePreference(storage), true);
});

test('voice guidance falls back to ON if storage contains unexpected value', () => {
  const storage = createMemoryStorage({ [VOICE_STORAGE_KEY]: 'invalid' });
  assert.equal(readStoredVoicePreference(storage), true);
});

test('selectBestVoice prioritizes natural Indian English and avoids espeak', () => {
  const voices: SpeechVoiceLike[] = [
    { name: 'espeak en', lang: 'en-US', localService: true },
    { name: 'Microsoft David Desktop', lang: 'en-US', localService: true },
    { name: 'Microsoft Neerja Online (Natural) - English (India)', lang: 'en-IN', localService: false },
    { name: 'Google Hindi', lang: 'hi-IN', localService: false },
  ];

  const chosen = selectBestVoice(voices, 'en');
  assert.equal(chosen?.name, 'Microsoft Neerja Online (Natural) - English (India)');
});

test('selectBestVoice prioritizes Hindi voice for hi language and ignores English-only voices if Hindi exists', () => {
  const voices: SpeechVoiceLike[] = [
    { name: 'Samantha', lang: 'en-US', localService: true },
    { name: 'Microsoft Swara Online (Natural) - Hindi (India)', lang: 'hi-IN', localService: false },
    { name: 'Google हिन्दी', lang: 'hi-IN', localService: false },
  ];

  const chosen = selectBestVoice(voices, 'hi');
  assert.equal(chosen?.lang, 'hi-IN');
});

test('selectBestVoice returns null when no suitable voice is available', () => {
  const voices: SpeechVoiceLike[] = [{ name: 'French Voice', lang: 'fr-FR' }];
  assert.equal(selectBestVoice(voices, 'hi'), null);
  assert.equal(selectBestVoice([], 'en'), null);
});

test('normalizeSpeechText cleans units, symbols, and hospital abbreviations', () => {
  assert.equal(
    normalizeSpeechText('Walk 12m → OPD Block A • Room G-02', 'en'),
    'Walk 12 meters to O P D Block A, Room G 02'
  );
  assert.equal(
    normalizeSpeechText('15m आगे बढ़ें → OPD', 'hi'),
    '15 मीटर आगे बढ़ें से ओपीडी'
  );
});

test('getSpeechProsody uses comfortable natural speaking speeds', () => {
  const en = getSpeechProsody('en');
  const hi = getSpeechProsody('hi');
  assert.ok(en.rate >= 0.85 && en.rate <= 1.05);
  assert.ok(hi.rate >= 0.85 && hi.rate <= 1.05);
  assert.equal(en.pitch, 1.0);
  assert.equal(hi.pitch, 1.0);
});

test('shouldSpeakInstruction prevents repeat and does not replay old step when toggling voice ON', () => {
  const key0 = buildSpeechStepKey('route-a', 0, 'en');
  const key1 = buildSpeechStepKey('route-a', 1, 'en');

  assert.equal(
    shouldSpeakInstruction({
      voiceEnabled: true,
      isNavigating: true,
      nextKey: key0,
      lastSpokenKey: null,
      justEnabledVoice: false,
    }),
    true
  );

  // Already spoken step should not repeat on re-render
  assert.equal(
    shouldSpeakInstruction({
      voiceEnabled: true,
      isNavigating: true,
      nextKey: key0,
      lastSpokenKey: key0,
      justEnabledVoice: false,
    }),
    false
  );

  // Re-enabling voice mid-step should not replay old step immediately
  assert.equal(
    shouldSpeakInstruction({
      voiceEnabled: true,
      isNavigating: true,
      nextKey: key0,
      lastSpokenKey: key0,
      justEnabledVoice: true,
    }),
    false
  );
  assert.equal(
    shouldSpeakInstruction({
      voiceEnabled: true,
      isNavigating: true,
      nextKey: key0,
      lastSpokenKey: null,
      justEnabledVoice: true,
    }),
    false
  );

  // Next step after re-enabling voice SHOULD speak
  assert.equal(
    shouldSpeakInstruction({
      voiceEnabled: true,
      isNavigating: true,
      nextKey: key1,
      lastSpokenKey: key0,
      justEnabledVoice: false,
    }),
    true
  );

  // Voice OFF should never speak
  assert.equal(
    shouldSpeakInstruction({
      voiceEnabled: false,
      isNavigating: true,
      nextKey: key1,
      lastSpokenKey: key0,
      justEnabledVoice: false,
    }),
    false
  );
});
