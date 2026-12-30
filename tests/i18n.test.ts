import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LANGUAGE_CODE,
  LANGUAGES,
  RTL_LANGUAGE_CODES,
} from '../src/i18n/languages';
import {
  computeLanguageCoverage,
  getAllLanguagesWithCoverage,
  getLanguageMeta,
  normalizeLanguageCode,
  searchLanguages,
  translate,
} from '../src/i18n/engine';
import { en } from '../src/i18n/en';

test('registry contains exactly 44 unique languages (1 default + 22 scheduled + 21 regional)', () => {
  assert.equal(LANGUAGES.length, 44);
  assert.equal(DEFAULT_LANGUAGE_CODE, 'en');

  const codes = new Set(LANGUAGES.map((l) => l.code));
  assert.equal(codes.size, 44);

  const defaultLangs = LANGUAGES.filter((l) => l.group === 'default');
  const scheduled = LANGUAGES.filter((l) => l.group === 'scheduled');
  const regional = LANGUAGES.filter((l) => l.group === 'regional');

  assert.equal(defaultLangs.length, 1);
  assert.equal(defaultLangs[0]?.code, 'en');
  assert.equal(scheduled.length, 22);
  assert.equal(regional.length, 21);

  for (const lang of LANGUAGES) {
    assert.ok(lang.englishName.trim().length > 0, `Missing English name for ${lang.code}`);
    assert.ok(lang.nativeName.trim().length > 0, `Missing native name for ${lang.code}`);
    assert.ok(lang.scriptLabel.trim().length > 0, `Missing script label for ${lang.code}`);
  }
});

test('all 22 Eighth Schedule language codes are present', () => {
  const expectedScheduled = [
    'as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai', 'ml',
    'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur',
  ];
  const actualScheduled = new Set(
    LANGUAGES.filter((l) => l.group === 'scheduled').map((l) => l.code),
  );
  for (const code of expectedScheduled) {
    assert.ok(actualScheduled.has(code), `Missing Eighth Schedule language: ${code}`);
  }
});

test('RTL direction is configured for Urdu, Sindhi, and Kashmiri only', () => {
  assert.deepEqual(
    [...RTL_LANGUAGE_CODES].sort(),
    ['ks', 'sd', 'ur'],
  );
  assert.equal(getLanguageMeta('ur').dir, 'rtl');
  assert.equal(getLanguageMeta('sd').dir, 'rtl');
  assert.equal(getLanguageMeta('ks').dir, 'rtl');
  assert.equal(getLanguageMeta('en').dir, 'ltr');
  assert.equal(getLanguageMeta('hi').dir, 'ltr');
  assert.equal(getLanguageMeta('ta').dir, 'ltr');
});

test('normalizeLanguageCode supports locale tags and falls back safely', () => {
  assert.equal(normalizeLanguageCode('hi-IN'), 'hi');
  assert.equal(normalizeLanguageCode('TA_in'), 'ta');
  assert.equal(normalizeLanguageCode('  ur  '), 'ur');
  assert.equal(normalizeLanguageCode('xx-unknown'), 'en');
  assert.equal(normalizeLanguageCode(null), 'en');
  assert.equal(normalizeLanguageCode(''), 'en');
});

test('coverage reporting is honest and accurate for complete, partial, and fallback languages', () => {
  const totalKeys = Object.keys(en).length;

  const completeCodes = [
    'en',
    // All 22 Eighth Schedule languages
    'as', 'bn', 'brx', 'doi', 'gu', 'hi', 'kn', 'ks', 'kok', 'mai', 'ml',
    'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur',
    // 5 complete major regional languages
    'bho', 'raj', 'hne', 'bgc', 'mag',
  ];

  for (const code of completeCodes) {
    const cov = computeLanguageCoverage(code);
    assert.equal(cov.tier, 'complete', `Expected ${code} to be complete`);
    assert.equal(cov.percent, 100, `Expected ${code} to have 100% coverage`);
    assert.equal(cov.translatedKeys, totalKeys, `Expected ${code} to have all ${totalKeys} keys`);
  }

  for (const code of ['gbm', 'kfy', 'him', 'kha', 'lus', 'trp', 'tcy', 'spv', 'anp', 'bra', 'bns', 'sck']) {
    const cov = computeLanguageCoverage(code);
    assert.equal(cov.tier, 'partial', `Expected ${code} to be partial`);
    assert.ok(cov.translatedKeys > 0 && cov.translatedKeys < totalKeys);
    assert.ok(cov.percent > 0 && cov.percent < 100);
  }

  for (const code of ['gon', 'kru', 'unr', 'hoc']) {
    const cov = computeLanguageCoverage(code);
    assert.equal(cov.tier, 'fallback', `Expected ${code} to be fallback`);
    assert.equal(cov.translatedKeys, 0);
    assert.equal(cov.percent, 0);
  }
});

test('translate returns localized value across every page section and falls back cleanly for unmapped languages', () => {
  assert.equal(translate('en', 'nav.home'), 'Home');
  assert.equal(translate('en', 'home.expTitle'), 'Two Experiences. One Connected System.');
  assert.notEqual(translate('hi', 'nav.home'), 'Home');
  assert.equal(translate('bn', 'nav.home'), 'হোম');
  assert.notEqual(translate('bn', 'home.expTitle'), en['home.expTitle']);
  assert.notEqual(translate('bn', 'home.myVisit'), en['home.myVisit']);
  assert.notEqual(translate('bn', 'home.impact3Desc'), en['home.impact3Desc']);
  assert.notEqual(translate('mr', 'home.expTitle'), en['home.expTitle']);
  assert.notEqual(translate('mr', 'home.myVisit'), en['home.myVisit']);
  assert.notEqual(translate('ta', 'home.expTitle'), en['home.expTitle']);
  assert.notEqual(translate('ur', 'home.expTitle'), en['home.expTitle']);
  assert.notEqual(translate('bho', 'home.expTitle'), en['home.expTitle']);
  assert.equal(translate('gon', 'home.getToken'), en['home.getToken']);
});

test('searchLanguages matches English name, native name, script, and ISO code', () => {
  const all = getAllLanguagesWithCoverage();

  assert.ok(searchLanguages('Tamil', all).some((l) => l.code === 'ta'));
  assert.ok(searchLanguages('हिन्दी', all).some((l) => l.code === 'hi'));
  assert.ok(searchLanguages('தமிழ்', all).some((l) => l.code === 'ta'));
  assert.ok(searchLanguages('اردو', all).some((l) => l.code === 'ur'));
  assert.ok(searchLanguages('Ol Chiki', all).some((l) => l.code === 'sat'));
  assert.ok(searchLanguages('Meetei Mayek', all).some((l) => l.code === 'mni'));
  assert.ok(searchLanguages('bho', all).some((l) => l.code === 'bho'));
  assert.ok(searchLanguages('sd', all).some((l) => l.code === 'sd'));
  assert.equal(searchLanguages('zzzz-no-such-language', all).length, 0);
});

test('Gujarati translation uses Gujarati script without stray Devanagari characters', () => {
  assert.equal(translate('gu', 'home.featNavTitle'), 'વિભાગ નેવિગેશન');
});
