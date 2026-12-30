import { en, type PartialTranslationDict, type TranslationKey } from './en';
import {
  DEFAULT_LANGUAGE_CODE,
  LANGUAGES,
  LANGUAGE_STORAGE_KEY,
} from './languages';
import type { LanguageCoverage, LanguageMeta, LanguageWithCoverage } from './types';
import { hi } from './translations/hi';
import { bn } from './translations/bn';
import { mr } from './translations/mr';
import { gu } from './translations/gu';
import { pa } from './translations/pa';
import { ur } from './translations/ur';
import { ta } from './translations/ta';
import { te } from './translations/te';
import { kn } from './translations/kn';
import { ml } from './translations/ml';
import { or } from './translations/or';
import { as } from './translations/as';
import { ne } from './translations/ne';
import { sa } from './translations/sa';
import { mai } from './translations/mai';
import { kok } from './translations/kok';
import { doi } from './translations/doi';
import { sd } from './translations/sd';
import { ks } from './translations/ks';
import { brx } from './translations/brx';
import { mni } from './translations/mni';
import { sat } from './translations/sat';
import { bho } from './translations/bho';
import { raj } from './translations/raj';
import { hne } from './translations/hne';
import { bgc } from './translations/bgc';
import { mag } from './translations/mag';
import { regionalTranslations } from './translations/regional';

const TOTAL_KEYS = Object.keys(en).length;

export const TRANSLATION_MAP: Record<string, PartialTranslationDict> = {
  en,
  // All 22 Eighth Schedule languages — complete (100% keys)
  hi,
  bn,
  mr,
  gu,
  pa,
  ur,
  ta,
  te,
  kn,
  ml,
  or,
  as,
  ne,
  sa,
  mai,
  kok,
  doi,
  sd,
  ks,
  brx,
  mni,
  sat,
  // Additional regional languages (5 complete + curated partial / honest fallback)
  ...regionalTranslations,
  bho,
  raj,
  hne,
  bgc,
  mag,
};

const LANGUAGE_BY_CODE = new Map<string, LanguageMeta>(
  LANGUAGES.map((lang) => [lang.code.toLowerCase(), lang]),
);

export function normalizeLanguageCode(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return DEFAULT_LANGUAGE_CODE;
  const cleaned = raw.trim().toLowerCase();
  if (LANGUAGE_BY_CODE.has(cleaned)) return cleaned;
  // Support locale tags like "hi-IN" -> "hi"
  const base = cleaned.split(/[-_]/)[0];
  if (base && LANGUAGE_BY_CODE.has(base)) return base;
  return DEFAULT_LANGUAGE_CODE;
}

export function getLanguageMeta(code: string | null | undefined): LanguageMeta {
  const normalized = normalizeLanguageCode(code);
  return LANGUAGE_BY_CODE.get(normalized) ?? LANGUAGES[0];
}

export function computeLanguageCoverage(code: string): LanguageCoverage {
  const normalized = normalizeLanguageCode(code);
  if (normalized === 'en') {
    return {
      translatedKeys: TOTAL_KEYS,
      totalKeys: TOTAL_KEYS,
      percent: 100,
      tier: 'complete',
    };
  }
  const dict = TRANSLATION_MAP[normalized] ?? {};
  let translatedKeys = 0;
  for (const key of Object.keys(en) as TranslationKey[]) {
    const val = dict[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      translatedKeys += 1;
    }
  }
  const percent = TOTAL_KEYS === 0 ? 0 : Math.round((translatedKeys / TOTAL_KEYS) * 100);
  const tier =
    translatedKeys >= TOTAL_KEYS
      ? 'complete'
      : translatedKeys > 0
        ? 'partial'
        : 'fallback';
  return {
    translatedKeys,
    totalKeys: TOTAL_KEYS,
    percent,
    tier,
  };
}

export function getAllLanguagesWithCoverage(): LanguageWithCoverage[] {
  return LANGUAGES.map((lang) => ({
    ...lang,
    coverage: computeLanguageCoverage(lang.code),
  }));
}

export function translate(code: string, key: TranslationKey): string {
  const normalized = normalizeLanguageCode(code);
  if (normalized !== 'en') {
    const dict = TRANSLATION_MAP[normalized];
    const candidate = dict?.[key];
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate;
    }
  }
  return en[key];
}

export function searchLanguages(
  query: string,
  list: readonly LanguageWithCoverage[],
): LanguageWithCoverage[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [...list];
  return list.filter((lang) => {
    if (lang.englishName.toLowerCase().includes(trimmed)) return true;
    if (lang.nativeName.toLowerCase().includes(trimmed)) return true;
    if (lang.code.toLowerCase().includes(trimmed)) return true;
    if (lang.scriptLabel.toLowerCase().includes(trimmed)) return true;
    return lang.searchKeywords.some((kw) => kw.toLowerCase().includes(trimmed));
  });
}

export function readStoredLanguage(): string {
  if (typeof window === 'undefined') return DEFAULT_LANGUAGE_CODE;
  try {
    return normalizeLanguageCode(window.localStorage.getItem(LANGUAGE_STORAGE_KEY));
  } catch {
    return DEFAULT_LANGUAGE_CODE;
  }
}

export function persistLanguage(code: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, normalizeLanguageCode(code));
  } catch {
    // ignore storage errors (private mode / quota)
  }
}

export function applyDocumentLanguageAttributes(code: string): void {
  if (typeof document === 'undefined') return;
  const meta = getLanguageMeta(code);
  const root = document.documentElement;
  root.lang = meta.code;
  root.dir = meta.dir;
  root.setAttribute('data-script', meta.script);
  root.setAttribute('data-lang', meta.code);
}
