import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Globe,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { searchLanguages } from '../i18n/engine';
import { ensureScriptFont, prefetchAllSelectorFonts } from '../i18n/fontLoader';
import type { LanguageWithCoverage } from '../i18n/types';

interface LanguageSelectorProps {
  variant?: 'desktop' | 'mobile' | 'compact' | 'drawer';
  onAfterSelect?: () => void;
}

type CoverageFilter = 'all' | 'complete' | 'partial' | 'fallback';

const QUICK_PICK_CODES = ['en', 'hi', 'bn', 'mr', 'te', 'ta', 'gu', 'ur', 'pa', 'kn'] as const;

const SCRIPT_FONT_FAMILY: Record<string, string> = {
  latin: '"DM Sans", system-ui, sans-serif',
  devanagari: '"Noto Sans Devanagari", "DM Sans", system-ui, sans-serif',
  bengali: '"Noto Sans Bengali", "DM Sans", system-ui, sans-serif',
  gujarati: '"Noto Sans Gujarati", "DM Sans", system-ui, sans-serif',
  gurmukhi: '"Noto Sans Gurmukhi", "DM Sans", system-ui, sans-serif',
  kannada: '"Noto Sans Kannada", "DM Sans", system-ui, sans-serif',
  malayalam: '"Noto Sans Malayalam", "DM Sans", system-ui, sans-serif',
  odia: '"Noto Sans Oriya", "DM Sans", system-ui, sans-serif',
  tamil: '"Noto Sans Tamil", "DM Sans", system-ui, sans-serif',
  telugu: '"Noto Sans Telugu", "DM Sans", system-ui, sans-serif',
  arabic: '"Noto Sans Arabic", "DM Sans", system-ui, sans-serif',
  'ol-chiki': '"Noto Sans Ol Chiki", "DM Sans", system-ui, sans-serif',
  'meetei-mayek': '"Noto Sans Meetei Mayek", "DM Sans", system-ui, sans-serif',
};

export function LanguageSelector({
  variant = 'desktop',
  onAfterSelect,
}: LanguageSelectorProps) {
  const { language, languageMeta, languages, setLanguage, resetLanguage, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CoverageFilter>('all');
  const [mounted, setMounted] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [toast, setToast] = useState<{ label: string; script: string; dir: 'ltr' | 'rtl' } | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const closeDialog = useCallback((restoreFocus = true) => {
    setOpen(false);
    setQuery('');
    setFilter('all');
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    // Non-blockingly load native script fonts only when the selector is actually opened
    prefetchAllSelectorFonts();

    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const focusTimer = window.setTimeout(() => {
      searchRef.current?.focus();
    }, 20);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDialog(true);
      } else if (
        event.key === '/' &&
        document.activeElement !== searchRef.current &&
        !(document.activeElement instanceof HTMLInputElement)
      ) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, closeDialog]);

  const counts = useMemo(() => {
    let complete = 0;
    let partial = 0;
    let fallback = 0;
    for (const item of languages) {
      if (item.coverage.tier === 'complete') complete += 1;
      else if (item.coverage.tier === 'partial') partial += 1;
      else fallback += 1;
    }
    return { all: languages.length, complete, partial, fallback };
  }, [languages]);

  const quickPicks = useMemo(() => {
    const byCode = new Map(languages.map((item) => [item.code, item]));
    return QUICK_PICK_CODES.map((code) => byCode.get(code)).filter(
      (item): item is LanguageWithCoverage => Boolean(item),
    );
  }, [languages]);

  const filtered = useMemo(() => {
    const searched = searchLanguages(query, languages);
    if (filter === 'all') return searched;
    return searched.filter((item) => item.coverage.tier === filter);
  }, [query, filter, languages]);

  const grouped = useMemo(() => {
    const def: LanguageWithCoverage[] = [];
    const scheduled: LanguageWithCoverage[] = [];
    const regional: LanguageWithCoverage[] = [];
    for (const item of filtered) {
      if (item.group === 'default') def.push(item);
      else if (item.group === 'scheduled') scheduled.push(item);
      else regional.push(item);
    }
    return { def, scheduled, regional };
  }, [filtered]);

  const showSwitchToast = useCallback((item: LanguageWithCoverage) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ label: item.nativeName, script: item.script, dir: item.dir });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2100);
  }, []);

  const handleSelect = useCallback(
    (item: LanguageWithCoverage) => {
      ensureScriptFont(item.script);
      setLanguage(item.code);
      setAnnouncement(`${t('lang.activeBanner')} ${item.englishName}`);
      showSwitchToast(item);
      setOpen(false);
      setQuery('');
      setFilter('all');
      onAfterSelect?.();
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    },
    [onAfterSelect, setLanguage, showSwitchToast, t],
  );

  const handleReset = useCallback(() => {
    const english = languages.find((item) => item.code === 'en');
    resetLanguage();
    if (english) showSwitchToast(english);
    setOpen(false);
    setQuery('');
    setFilter('all');
    onAfterSelect?.();
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  }, [languages, onAfterSelect, resetLanguage, showSwitchToast]);

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && filtered.length > 0 && query.trim().length > 0) {
      event.preventDefault();
      handleSelect(filtered[0]);
    }
  };

  const getCoverageLabel = (item: LanguageWithCoverage): string => {
    if (item.coverage.tier === 'complete') return t('lang.coverageComplete');
    if (item.coverage.tier === 'partial') {
      return `${t('lang.coveragePartial')} (${item.coverage.percent}%)`;
    }
    return t('lang.coverageFallback');
  };

  // Matches ThemeToggle's elevated white / midnight-blue button craftsmanship identically
  const triggerClass =
    variant === 'drawer'
      ? 'group w-full flex items-center justify-between gap-3 px-3 py-2.5 min-h-[48px] rounded-xl text-[14.5px] font-medium text-[#0B1428] dark:text-[#F3F6FC] bg-slate-50/90 dark:bg-[#16243A] hover:bg-[#EAF3FF]/80 dark:hover:bg-[#1C2D45] border border-slate-200/90 dark:border-[#2B3D57] hover:border-[#1677F2]/40 dark:hover:border-[#38BDF8]/55 transition-[background-color,border-color,transform] duration-150 active:scale-[0.985] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#55D6E8]'
      : variant === 'mobile'
        ? 'group inline-flex items-center justify-center gap-1 h-9 px-2.5 rounded-lg border border-slate-200/90 dark:border-[#2B3D57] bg-white dark:bg-[#111E33] text-[#0B1428] dark:text-[#F3F6FC] shadow-[0_1px_2px_rgba(11,20,40,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-[#1677F2]/45 hover:bg-[#F1F6FD] dark:hover:border-[#38BDF8]/60 dark:hover:bg-[#172844] text-[12px] font-semibold transition-[background-color,border-color,transform] duration-150 active:scale-95 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#38BDF8]'
        : variant === 'compact'
          ? 'group inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg border border-slate-200/90 dark:border-[#2B3D57] bg-white dark:bg-[#111E33] text-[#123B66] dark:text-[#F3F6FC] shadow-[0_1px_2px_rgba(11,20,40,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-[#1677F2]/45 hover:bg-[#F1F6FD] dark:hover:border-[#38BDF8]/60 dark:hover:bg-[#172844] text-xs font-semibold transition-[background-color,border-color,transform] duration-150 active:scale-95 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#38BDF8]'
          : 'group inline-flex items-center justify-center gap-2 h-10 ps-2 pe-2.5 rounded-xl border border-slate-200/90 dark:border-[#2B3D57] bg-white dark:bg-[#111E33] text-[#0B1428] dark:text-[#F3F6FC] shadow-[0_1px_2px_rgba(11,20,40,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-[#1677F2]/45 hover:bg-[#F1F6FD] dark:hover:border-[#38BDF8]/60 dark:hover:bg-[#172844] text-[13px] font-semibold transition-[background-color,border-color,box-shadow,transform] duration-150 hover:shadow-[0_4px_14px_rgba(22,119,242,0.12)] dark:hover:shadow-[0_4px_16px_rgba(56,189,248,0.12)] active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#38BDF8]';

  const renderGroup = (title: string, items: LanguageWithCoverage[]) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B] dark:text-[#8B9BB2]">
            {title}
          </h3>
          <span className="text-[11px] font-medium tabular-nums text-[#94A3B8] dark:text-[#64748B]">
            {items.length}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {items.map((item) => {
            const active = item.code === language;
            const scriptFont = SCRIPT_FONT_FAMILY[item.script] ?? SCRIPT_FONT_FAMILY.latin;
            return (
              <button
                key={item.code}
                type="button"
                role="option"
                aria-selected={active}
                onMouseEnter={() => ensureScriptFont(item.script)}
                onClick={() => handleSelect(item)}
                className={`group flex items-start justify-between gap-2.5 w-full rounded-xl border px-3.5 py-2.5 text-start transition-[background-color,border-color,transform] duration-150 active:scale-[0.985] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#55D6E8] ${
                  active
                    ? 'bg-[#EAF3FF] dark:bg-[#183B68] border-[#1677F2]/55 dark:border-[#55D6E8]/65 text-[#0A2558] dark:text-white shadow-[0_2px_10px_rgba(22,119,242,0.12)]'
                    : 'bg-white dark:bg-[#16243A]/75 border-slate-200/85 dark:border-[#2B3B52] hover:bg-slate-50 dark:hover:bg-[#1C2D45] hover:border-[#1677F2]/35 dark:hover:border-[#3D5270] text-[#0B1428] dark:text-[#F3F6FC]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span
                      dir={item.dir}
                      className="text-[15px] font-semibold leading-snug truncate"
                      style={{ fontFamily: scriptFont }}
                    >
                      {item.nativeName}
                    </span>
                    {item.dir === 'rtl' && (
                      <span className="text-[10px] font-mono font-semibold text-[#1D4ED8] dark:text-[#55D6E8] uppercase">
                        {t('lang.rtlBadge')}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#475569] dark:text-[#B7C4D8] truncate mt-0.5">
                    {item.englishName}
                  </p>
                  <p
                    className={`text-[11px] mt-1 tabular-nums inline-flex items-center gap-1.5 ${
                      item.coverage.tier === 'complete'
                        ? 'text-[#0F766E] dark:text-[#4FD1A5] font-medium'
                        : 'text-[#64748B] dark:text-[#8B9BB2]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        item.coverage.tier === 'complete'
                          ? 'bg-[#16A36A] dark:bg-[#4FD1A5]'
                          : item.coverage.tier === 'partial'
                            ? 'bg-[#F59E0B] dark:bg-[#F6C66A]'
                            : 'bg-slate-300 dark:bg-slate-600'
                      }`}
                    />
                    {getCoverageLabel(item)}
                  </p>
                </div>

                <span
                  aria-hidden="true"
                  className={`mt-1 w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-[opacity,transform] duration-150 ${
                    active
                      ? 'bg-[#1677F2] dark:bg-[#55D6E8] text-white dark:text-[#0B1220] opacity-100 scale-100'
                      : 'opacity-0 scale-75'
                  }`}
                >
                  <Check className="w-3 h-3" strokeWidth={2.8} />
                </span>
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  const filterChips: { id: CoverageFilter; label: string; count: number }[] = [
    { id: 'all', label: t('lang.buttonText'), count: counts.all },
    { id: 'complete', label: t('lang.coverageComplete'), count: counts.complete },
    { id: 'partial', label: t('lang.coveragePartial').split('·')[0].trim(), count: counts.partial },
    { id: 'fallback', label: t('lang.coverageFallback'), count: counts.fallback },
  ];

  return (
    <>
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        onMouseEnter={prefetchAllSelectorFonts}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${t('lang.triggerAria')}: ${languageMeta.englishName}`}
        title={`${t('lang.triggerAria')} · ${languageMeta.englishName}`}
        className={triggerClass}
        data-testid="language-selector-trigger"
      >
        {variant === 'drawer' ? (
          <>
            <span className="flex items-center gap-3 min-w-0">
              <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-[#EAF3FF] dark:bg-[#183B68] text-[#1677F2] dark:text-[#55D6E8] shrink-0 transition-transform duration-200 group-hover:rotate-12">
                <Globe className="w-[17px] h-[17px]" strokeWidth={2.1} />
              </span>
              <span className="truncate font-semibold">{t('lang.buttonText')}</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              <span
                dir={languageMeta.dir}
                className="text-xs font-semibold text-[#1769E0] dark:text-[#55D6E8] truncate max-w-[116px]"
                style={{ fontFamily: SCRIPT_FONT_FAMILY[languageMeta.script] }}
              >
                {languageMeta.nativeName}
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 rtl:rotate-180" />
            </span>
          </>
        ) : variant === 'mobile' ? (
          <>
            <Globe
              aria-hidden="true"
              className="w-3.5 h-3.5 text-[#1677F2] dark:text-[#55D6E8] shrink-0 transition-transform duration-200 group-hover:rotate-12"
              strokeWidth={2.2}
            />
            <span className="font-mono tracking-tight text-[11.5px]">
              {languageMeta.code.toUpperCase()}
            </span>
            <ChevronDown
              aria-hidden="true"
              className={`w-3 h-3 text-[#64748B] dark:text-[#8B9BB2] shrink-0 transition-transform duration-200 ${
                open ? 'rotate-180' : ''
              }`}
              strokeWidth={2.2}
            />
          </>
        ) : (
          <>
            <span
              aria-hidden="true"
              className="flex items-center justify-center w-6 h-6 rounded-lg bg-[#EAF3FF] dark:bg-[#183B68] text-[#1677F2] dark:text-[#55D6E8] shrink-0 transition-transform duration-200 group-hover:rotate-12"
            >
              <Globe className="w-3.5 h-3.5" strokeWidth={2.2} />
            </span>
            <span
              dir={languageMeta.dir}
              className="truncate max-w-[92px] leading-none"
              style={{ fontFamily: SCRIPT_FONT_FAMILY[languageMeta.script] }}
            >
              {languageMeta.shortLabel}
            </span>
            <ChevronDown
              aria-hidden="true"
              className={`w-3.5 h-3.5 text-[#64748B] dark:text-[#8B9BB2] shrink-0 transition-transform duration-200 ${
                open ? 'rotate-180' : ''
              }`}
              strokeWidth={2.2}
            />
          </>
        )}
      </button>

      {/* Non-blocking smooth toast confirmation after switching language */}
      {mounted &&
        toast &&
        createPortal(
          <div className="fixed bottom-5 inset-x-0 z-[160] flex justify-center px-3 pointer-events-none">
            <div
              role="status"
              aria-live="polite"
              data-testid="language-switch-toast"
              className="alb-toast-enter px-4 py-2.5 rounded-full bg-[#0A2558] dark:bg-[#1C2D45] text-white border border-white/15 dark:border-[#38BDF8]/35 shadow-[0_12px_32px_rgba(4,11,26,0.32)] flex items-center gap-2 text-xs sm:text-[13px] font-medium whitespace-nowrap max-w-[92vw]"
            >
              <span className="w-4.5 h-4.5 rounded-full bg-[#16A36A] text-white flex items-center justify-center shrink-0">
                <Check className="w-3 h-3" strokeWidth={2.8} />
              </span>
              <span
                dir={toast.dir}
                className="font-semibold"
                style={{ fontFamily: SCRIPT_FONT_FAMILY[toast.script] ?? SCRIPT_FONT_FAMILY.latin }}
              >
                {toast.label}
              </span>
              <span className="text-white/70 hidden sm:inline">· {t('lang.activeBanner')}</span>
            </div>
          </div>,
          document.body,
        )}

      {mounted &&
        open &&
        createPortal(
          <div
            className="alb-backdrop-enter fixed inset-0 z-[150] bg-[#040B1A]/54 dark:bg-[#020612]/72 flex items-center justify-center p-3 sm:p-5"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                closeDialog(true);
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="alb-lang-dialog-title"
              data-testid="language-selector-dialog"
              className="alb-lang-dialog-enter alb-lang-dialog w-full max-w-4xl max-h-[88dvh] flex flex-col rounded-2xl bg-white dark:bg-[#111C2E] border border-slate-200/95 dark:border-[#2B3B52] shadow-[0_24px_70px_rgba(4,11,26,0.36)] overflow-hidden"
            >
              {/* Dialog Header */}
              <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-200/85 dark:border-[#2B3B52] flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2
                    id="alb-lang-dialog-title"
                    className="font-display text-lg sm:text-xl font-bold text-[#0B1428] dark:text-[#F3F6FC] flex items-center gap-2.5"
                  >
                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#EAF3FF] dark:bg-[#183B68] text-[#1677F2] dark:text-[#55D6E8] shrink-0">
                      <Globe className="w-4.5 h-4.5" strokeWidth={2.2} />
                    </span>
                    <span className="truncate">{t('lang.modalTitle')}</span>
                  </h2>
                  <p className="text-xs sm:text-sm text-[#475569] dark:text-[#B7C4D8] mt-1">
                    {t('lang.modalSubtitle')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => closeDialog(true)}
                  aria-label={t('lang.closeDialog')}
                  className="p-2 rounded-xl text-[#64748B] dark:text-[#B7C4D8] hover:bg-slate-100 dark:hover:bg-[#1C2D45] hover:text-[#0B1428] dark:hover:text-white transition-colors duration-150 cursor-pointer shrink-0"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              {/* Search, Quick Picks & Coverage Filter Bar */}
              <div className="px-5 sm:px-6 py-3.5 border-b border-slate-200/75 dark:border-[#2B3B52] bg-slate-50/80 dark:bg-[#0E192A]/85 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <div className="relative flex-1">
                    <Search
                      aria-hidden="true"
                      className="w-4 h-4 text-[#64748B] dark:text-[#8B9BB2] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      ref={searchRef}
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={handleSearchKeyDown}
                      placeholder={t('lang.searchPlaceholder')}
                      aria-label={t('lang.searchPlaceholder')}
                      data-testid="language-search-input"
                      className="w-full ps-10 pe-9 py-2.5 text-sm rounded-xl bg-white dark:bg-[#111C2E] border border-slate-200 dark:border-[#2B3B52] text-[#0B1428] dark:text-[#F3F6FC] placeholder:text-[#64748B]/75 dark:placeholder:text-[#8B9BB2]/70 focus:outline-none focus:border-[#1677F2] dark:focus:border-[#55D6E8] transition-colors duration-150"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuery('');
                          searchRef.current?.focus();
                        }}
                        aria-label={t('common.clear')}
                        className="p-1 rounded-md text-[#64748B] hover:text-[#0B1428] dark:hover:text-white absolute end-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {language !== 'en' && (
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-[#123B66] dark:text-[#F3F6FC] bg-white dark:bg-[#16243A] border border-slate-200 dark:border-[#2B3B52] hover:bg-[#EAF3FF] dark:hover:bg-[#1C2D45] hover:border-[#1677F2]/40 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {t('lang.resetToEnglish')}
                    </button>
                  )}
                </div>

                {/* One-tap quick picks when not searching */}
                {!query.trim() && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <Sparkles className="w-3.5 h-3.5 text-[#1677F2] dark:text-[#55D6E8] shrink-0 me-0.5" aria-hidden="true" />
                    {quickPicks.map((item) => {
                      const active = item.code === language;
                      return (
                        <button
                          key={item.code}
                          type="button"
                          onClick={() => handleSelect(item)}
                          style={{ fontFamily: SCRIPT_FONT_FAMILY[item.script] ?? SCRIPT_FONT_FAMILY.latin }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                            active
                              ? 'bg-[#1677F2] dark:bg-[#55D6E8] text-white dark:text-[#0B1220] border-[#1677F2] dark:border-[#55D6E8]'
                              : 'bg-white dark:bg-[#16243A] text-[#334155] dark:text-slate-200 border-slate-200/90 dark:border-[#2B3B52] hover:border-[#1677F2]/45 hover:text-[#0A2558] dark:hover:text-white'
                          }`}
                        >
                          <span dir={item.dir}>{item.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Coverage filter chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {filterChips.map((chip) => {
                    const active = filter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setFilter(chip.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#0A2558] dark:bg-[#F3F6FC] text-white dark:text-[#0B1220]'
                            : 'bg-transparent text-[#475569] dark:text-[#B7C4D8] hover:bg-slate-200/60 dark:hover:bg-[#1C2D45]'
                        }`}
                      >
                        <span>{chip.label}</span>
                        <span className="tabular-nums opacity-75">{chip.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable Language Grid */}
              <div
                role="listbox"
                aria-label={t('lang.modalTitle')}
                className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-6"
              >
                {filtered.length === 0 ? (
                  <div className="py-12 text-center space-y-2.5">
                    <p className="text-sm font-medium text-[#475569] dark:text-[#B7C4D8]">
                      {t('lang.noResults')}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setFilter('all');
                        searchRef.current?.focus();
                      }}
                      className="text-xs font-semibold text-[#1769E0] dark:text-[#55D6E8] hover:underline cursor-pointer"
                    >
                      {t('common.clear')}
                    </button>
                  </div>
                ) : (
                  <>
                    {renderGroup(t('lang.groupDefault'), grouped.def)}
                    {renderGroup(t('lang.groupScheduled'), grouped.scheduled)}
                    {renderGroup(t('lang.groupRegional'), grouped.regional)}
                  </>
                )}
              </div>

              {/* Honest Translation Notice Footer */}
              <div className="px-5 sm:px-6 py-3 border-t border-slate-200/80 dark:border-[#2B3B52] bg-slate-50/85 dark:bg-[#0E192A]/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-[#8B9BB2]">
                <p className="leading-relaxed max-w-2xl">{t('lang.honestyNote')}</p>
                <span className="font-semibold text-[#0B1428] dark:text-[#F3F6FC] whitespace-nowrap shrink-0">
                  {t('lang.selectedLabel')}: {languageMeta.englishName}
                </span>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
