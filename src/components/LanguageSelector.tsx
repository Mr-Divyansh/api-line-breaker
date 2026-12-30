import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Globe, RotateCcw, Search, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { searchLanguages } from '../i18n/engine';
import type { LanguageWithCoverage } from '../i18n/types';

interface LanguageSelectorProps {
  variant?: 'desktop' | 'mobile' | 'compact' | 'drawer';
  onAfterSelect?: () => void;
}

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
  const [mounted, setMounted] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      searchRef.current?.focus();
    }, 30);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        window.requestAnimationFrame(() => triggerRef.current?.focus());
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const filtered = useMemo(() => searchLanguages(query, languages), [query, languages]);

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

  const handleSelect = (code: string, englishName: string) => {
    setLanguage(code);
    setAnnouncement(`${t('lang.activeBanner')} ${englishName}`);
    setOpen(false);
    setQuery('');
    onAfterSelect?.();
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const getCoverageLabel = (item: LanguageWithCoverage): string => {
    if (item.coverage.tier === 'complete') return t('lang.coverageComplete');
    if (item.coverage.tier === 'partial') {
      return `${t('lang.coveragePartial')} (${item.coverage.percent}%)`;
    }
    return t('lang.coverageFallback');
  };

  const triggerClass =
    variant === 'drawer'
      ? 'w-full flex items-center justify-between gap-3 px-3 py-2.5 min-h-[46px] rounded-xl text-[14px] font-medium text-[#334155] dark:text-slate-200 bg-slate-100/80 dark:bg-[#16243A] hover:bg-slate-200/70 dark:hover:bg-[#1C2D45] border border-slate-200/80 dark:border-[#2B3B52] transition-colors cursor-pointer'
      : variant === 'mobile'
        ? 'inline-flex items-center justify-center gap-1 h-9 px-2 rounded-xl border border-slate-200/90 dark:border-[#2B3B52] bg-slate-50/90 dark:bg-[#16243A] text-[#0B1428] dark:text-[#F3F6FC] hover:bg-slate-100 dark:hover:bg-[#1C2D45] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        : variant === 'compact'
          ? 'inline-flex items-center justify-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B3B52] bg-slate-50 dark:bg-[#16243A] text-[#123B66] dark:text-[#F3F6FC] hover:bg-slate-100 dark:hover:bg-[#1C2D45] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer'
          : 'inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-full border border-slate-200/90 dark:border-[#2B3B52] bg-slate-50/90 dark:bg-[#16243A] text-[#0B1428] dark:text-[#F3F6FC] hover:bg-slate-100 dark:hover:bg-[#1C2D45] text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  const renderGroup = (title: string, items: LanguageWithCoverage[]) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B] dark:text-[#8B9BB2] px-1">
          {title}
        </h3>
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
                onClick={() => handleSelect(item.code, item.englishName)}
                className={`group flex items-start justify-between gap-2.5 w-full rounded-xl border px-3.5 py-2.5 text-start transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1677F2] dark:focus-visible:outline-[#55D6E8] ${
                  active
                    ? 'bg-[#EAF3FF] dark:bg-[#183B68] border-[#1677F2]/50 dark:border-[#55D6E8]/60 text-[#0A2558] dark:text-white'
                    : 'bg-white dark:bg-[#16243A]/70 border-slate-200/85 dark:border-[#2B3B52] hover:bg-slate-50 dark:hover:bg-[#1C2D45] hover:border-slate-300 dark:hover:border-[#3D5270] text-[#0B1428] dark:text-[#F3F6FC]'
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
                    className={`text-[11px] mt-1 tabular-nums ${
                      item.coverage.tier === 'complete'
                        ? 'text-[#0F766E] dark:text-[#4FD1A5] font-medium'
                        : 'text-[#64748B] dark:text-[#8B9BB2]'
                    }`}
                  >
                    {getCoverageLabel(item)}
                  </p>
                </div>

                <span
                  aria-hidden="true"
                  className={`mt-1 w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-opacity ${
                    active
                      ? 'bg-[#1677F2] dark:bg-[#55D6E8] text-white dark:text-[#0B1220] opacity-100'
                      : 'opacity-0'
                  }`}
                >
                  <Check className="w-3 h-3" strokeWidth={2.6} />
                </span>
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <>
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${t('lang.triggerAria')}: ${languageMeta.englishName}`}
        className={triggerClass}
        data-testid="language-selector-trigger"
      >
        {variant === 'drawer' ? (
          <>
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-white dark:bg-[#1C2D45] text-[#1769E0] dark:text-[#55D6E8] border border-slate-200/80 dark:border-[#2B3B52] shrink-0">
                <Globe className="w-4 h-4" strokeWidth={2} />
              </span>
              <span className="truncate font-semibold">{t('lang.buttonText')}</span>
            </span>
            <span
              className="text-xs font-medium text-[#475569] dark:text-[#B7C4D8] truncate max-w-[120px]"
              style={{ fontFamily: SCRIPT_FONT_FAMILY[languageMeta.script] }}
            >
              {languageMeta.nativeName}
            </span>
          </>
        ) : (
          <>
            <Globe aria-hidden="true" className="w-3.5 h-3.5 text-[#1769E0] dark:text-[#55D6E8] shrink-0" strokeWidth={2.1} />
            <span
              className="truncate max-w-[68px]"
              style={{ fontFamily: SCRIPT_FONT_FAMILY[languageMeta.script] }}
            >
              {variant === 'mobile' ? languageMeta.code.toUpperCase() : languageMeta.shortLabel}
            </span>
          </>
        )}
      </button>

      {mounted &&
        open &&
        createPortal(
          <div
            className="fixed inset-0 z-[150] bg-[#040B1A]/58 dark:bg-[#020612]/72 backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-5"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setOpen(false);
                window.requestAnimationFrame(() => triggerRef.current?.focus());
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="alb-lang-dialog-title"
              data-testid="language-selector-dialog"
              className="alb-popup-enter alb-lang-dialog w-full max-w-4xl max-h-[88dvh] flex flex-col rounded-2xl bg-white dark:bg-[#111C2E] border border-slate-200 dark:border-[#2B3B52] shadow-[0_24px_70px_rgba(4,11,26,0.34)] overflow-hidden"
            >
              {/* Dialog Header */}
              <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-200/85 dark:border-[#2B3B52] flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2
                    id="alb-lang-dialog-title"
                    className="font-display text-lg sm:text-xl font-bold text-[#0B1428] dark:text-[#F3F6FC] flex items-center gap-2"
                  >
                    <Globe className="w-5 h-5 text-[#1769E0] dark:text-[#55D6E8] shrink-0" />
                    {t('lang.modalTitle')}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#475569] dark:text-[#B7C4D8] mt-1">
                    {t('lang.modalSubtitle')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    window.requestAnimationFrame(() => triggerRef.current?.focus());
                  }}
                  aria-label={t('lang.closeDialog')}
                  className="p-2 rounded-lg text-[#64748B] dark:text-[#B7C4D8] hover:bg-slate-100 dark:hover:bg-[#1C2D45] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              {/* Search Bar */}
              <div className="px-5 sm:px-6 py-3.5 border-b border-slate-200/75 dark:border-[#2B3B52] bg-slate-50/75 dark:bg-[#0E192A]/80 flex flex-col sm:flex-row sm:items-center gap-3">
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
                    placeholder={t('lang.searchPlaceholder')}
                    aria-label={t('lang.searchPlaceholder')}
                    data-testid="language-search-input"
                    className="w-full ps-10 pe-9 py-2.5 text-sm rounded-xl bg-white dark:bg-[#111C2E] border border-slate-200 dark:border-[#2B3B52] text-[#0B1428] dark:text-[#F3F6FC] placeholder:text-[#64748B]/75 dark:placeholder:text-[#8B9BB2]/70 focus:outline-none focus:border-[#1677F2] dark:focus:border-[#55D6E8]"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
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
                    onClick={() => {
                      resetLanguage();
                      setOpen(false);
                      onAfterSelect?.();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#123B66] dark:text-[#F3F6FC] bg-white dark:bg-[#16243A] border border-slate-200 dark:border-[#2B3B52] hover:bg-slate-100 dark:hover:bg-[#1C2D45] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t('lang.resetToEnglish')}
                  </button>
                )}
              </div>

              {/* Scrollable Language Grid */}
              <div
                role="listbox"
                aria-label={t('lang.modalTitle')}
                className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-6"
              >
                {filtered.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <p className="text-sm font-medium text-[#475569] dark:text-[#B7C4D8]">
                      {t('lang.noResults')}
                    </p>
                    <button
                      type="button"
                      onClick={() => setQuery('')}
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
                <span className="font-medium text-[#0B1428] dark:text-[#F3F6FC] whitespace-nowrap shrink-0">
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
