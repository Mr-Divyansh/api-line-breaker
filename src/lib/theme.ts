export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'alb_theme';

export const LIGHT_THEME_COLOR = '#0A2558';
export const DARK_THEME_COLOR = '#0B1220';

export function resolveInitialTheme(
  stored: string | null | undefined,
  prefersDark = false,
): ThemeMode {
  if (stored === 'dark' || stored === 'light') {
    return stored;
  }
  return prefersDark ? 'dark' : 'light';
}

export function getNextTheme(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

/**
 * Computes the exact minimum circle radius (in px) from a viewport click
 * coordinate (clickX, clickY) needed to completely cover all four corners
 * of a viewport measuring viewportW x viewportH.
 */
export function computeRevealRadius(
  clickX: number,
  clickY: number,
  viewportW: number,
  viewportH: number,
): number {
  const safeW = Math.max(1, viewportW);
  const safeH = Math.max(1, viewportH);
  const clampedX = Math.max(0, Math.min(safeW, clickX));
  const clampedY = Math.max(0, Math.min(safeH, clickY));
  const maxX = Math.max(clampedX, safeW - clampedX);
  const maxY = Math.max(clampedY, safeH - clampedY);
  return Math.ceil(Math.hypot(maxX, maxY));
}

/**
 * Resolves the reveal origin coordinates in viewport space.
 * Falls back to the center of the toggle button rect for keyboard activations
 * where browsers send clientX === 0 and clientY === 0.
 */
export function resolveToggleOrigin(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): { x: number; y: number } {
  if (clientX > 0 || clientY > 0) {
    return { x: Math.round(clientX), y: Math.round(clientY) };
  }
  return {
    x: Math.round(rect.left + rect.width / 2),
    y: Math.round(rect.top + rect.height / 2),
  };
}

export function readStoredTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // ignore storage access issues
  }
  return 'light';
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.setAttribute('data-theme', theme);
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
  }
}

export function persistTheme(theme: ThemeMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage quota errors
  }
}
