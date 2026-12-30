import { en, type PartialTranslationDict, type TranslationKey } from './en';
import {
  DEFAULT_LANGUAGE_CODE,
  LANGUAGES,
  LANGUAGE_STORAGE_KEY,
} from './languages';
import type { LanguageCoverage, LanguageMeta, LanguageWithCoverage } from './types';
import { hi } from './translations/hi';
import { scheduledMajorTranslations } from './translations/scheduledMajor';
import { scheduledOtherTranslations } from './translations/scheduledOther';
import { regionalTranslations } from './translations/regional';

const TOTAL_KEYS = Object.keys(en).length;

export const TRANSLATION_MAP: Record<string, PartialTranslationDict> = {
  en,
  hi,
  ...scheduledMajorTranslations,
  ...scheduledOtherTranslations,
  ...regionalTranslations,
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
