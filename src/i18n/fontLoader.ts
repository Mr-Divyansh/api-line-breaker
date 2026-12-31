const SCRIPT_GOOGLE_FAMILY: Record<string, string> = {
  devanagari: 'Noto+Sans+Devanagari:wght@400;500;600;700',
  bengali: 'Noto+Sans+Bengali:wght@400;500;600;700',
  gujarati: 'Noto+Sans+Gujarati:wght@400;500;600;700',
  gurmukhi: 'Noto+Sans+Gurmukhi:wght@400;500;600;700',
  kannada: 'Noto+Sans+Kannada:wght@400;500;600;700',
  malayalam: 'Noto+Sans+Malayalam:wght@400;500;600;700',
  odia: 'Noto+Sans+Oriya:wght@400;500;600;700',
  tamil: 'Noto+Sans+Tamil:wght@400;500;600;700',
  telugu: 'Noto+Sans+Telugu:wght@400;500;600;700',
  arabic: 'Noto+Sans+Arabic:wght@400;500;600;700',
  'ol-chiki': 'Noto+Sans+Ol+Chiki:wght@400;500;600;700',
  'meetei-mayek': 'Noto+Sans+Meetei+Mayek:wght@400;500;600;700',
};

const loadedScripts = new Set<string>();
let allSelectorFontsLoaded = false;

/**
 * Loads the Google Font stylesheet for a single script on demand so initial
 * English page load stays fast and never blocks on 12 unused Indic/Arabic fonts.
 */
export function ensureScriptFont(script: string): void {
  if (typeof document === 'undefined') return;
  if (!script || script === 'latin' || loadedScripts.has(script) || allSelectorFontsLoaded) return;

  const family = SCRIPT_GOOGLE_FAMILY[script];
  if (!family) return;

  const existing = document.querySelector(`link[data-alb-font="${script}"]`);
  if (existing) {
    loadedScripts.add(script);
    return;
  }

  loadedScripts.add(script);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.setAttribute('data-alb-font', script);
  link.href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`;
  document.head.appendChild(link);
}

/**
 * Non-blockingly loads all Indian script fonts once the user opens the language
 * picker so every native name renders cleanly without slowing first paint.
 */
export function prefetchAllSelectorFonts(): void {
  if (typeof document === 'undefined' || allSelectorFontsLoaded) return;
  const existing = document.querySelector('link[data-alb-font="all-scripts"]');
  if (existing) {
    allSelectorFontsLoaded = true;
    return;
  }

  const missingFamilies = Object.entries(SCRIPT_GOOGLE_FAMILY)
    .filter(([script]) => !loadedScripts.has(script))
    .map(([, family]) => `family=${family}`);

  if (missingFamilies.length === 0) {
    allSelectorFontsLoaded = true;
    return;
  }

  const inject = () => {
    if (allSelectorFontsLoaded) return;
    allSelectorFontsLoaded = true;
    for (const script of Object.keys(SCRIPT_GOOGLE_FAMILY)) {
      loadedScripts.add(script);
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.setAttribute('data-alb-font', 'all-scripts');
    link.href = `https://fonts.googleapis.com/css2?${missingFamilies.join('&')}&display=swap`;
    document.head.appendChild(link);
  };

  if (typeof window !== 'undefined' && typeof (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback === 'function') {
    (window as Window & { requestIdleCallback: (cb: () => void) => number }).requestIdleCallback(inject);
  } else {
    window.setTimeout(inject, 0);
  }
}
