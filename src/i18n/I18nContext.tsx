import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  applyDocumentLanguageAttributes,
  getAllLanguagesWithCoverage,
  getLanguageMeta,
  normalizeLanguageCode,
  persistLanguage,
  readStoredLanguage,
  translate,
} from './engine';
import { ensureScriptFont } from './fontLoader';
import { DEFAULT_LANGUAGE_CODE } from './languages';
import type { TranslationKey } from './en';
import type { LanguageWithCoverage } from './types';

interface I18nContextValue {
  language: string;
  languageMeta: LanguageWithCoverage;
  languages: LanguageWithCoverage[];
  dir: 'ltr' | 'rtl';
  setLanguage: (code: string) => void;
  resetLanguage: () => void;
  t: (key: TranslationKey) => string;
}

const ALL_LANGUAGES = getAllLanguagesWithCoverage();
const FALLBACK_META = ALL_LANGUAGES[0];

const I18nContext = createContext<I18nContextValue>({
  language: DEFAULT_LANGUAGE_CODE,
  languageMeta: FALLBACK_META,
  languages: ALL_LANGUAGES,
  dir: 'ltr',
  setLanguage: () => undefined,
  resetLanguage: () => undefined,
  t: (key) => translate(DEFAULT_LANGUAGE_CODE, key),
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<string>(() => readStoredLanguage());

  useEffect(() => {
    const meta = getLanguageMeta(language);
    ensureScriptFont(meta.script);
    applyDocumentLanguageAttributes(language);
    persistLanguage(language);
  }, [language]);

  const setLanguage = useCallback((code: string) => {
    const normalized = normalizeLanguageCode(code);
    setLanguageState(normalized);
  }, []);

  const resetLanguage = useCallback(() => {
    setLanguageState(DEFAULT_LANGUAGE_CODE);
  }, []);

  const t = useCallback((key: TranslationKey) => translate(language, key), [language]);

  const languageMeta = useMemo(() => {
    return (
      ALL_LANGUAGES.find((item) => item.code === language) ?? {
        ...getLanguageMeta(language),
        coverage: FALLBACK_META.coverage,
      }
    );
  }, [language]);

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      languageMeta,
      languages: ALL_LANGUAGES,
      dir: languageMeta.dir,
      setLanguage,
      resetLanguage,
      t,
    }),
    [language, languageMeta, setLanguage, resetLanguage, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
