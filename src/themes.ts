import type { DeckButton, ThemePalette } from './types';

export const PRESET_THEMES: Record<string, ThemePalette> = {
  'Nord Matte': {
    bg: '#1e222a',
    surface: '#2e3440',
    border: '#3b4252',
    text: '#eceff4',
    muted: '#d8dee9',
    accent: '#88c0d0',
  },
  'Catppuccin Purple': {
    bg: '#1e1e2e',
    surface: '#313244',
    border: '#45475a',
    text: '#cdd6f4',
    muted: '#a6adc8',
    accent: '#cba6f7',
  },
  'Rosso & Nero': {
    bg: '#18181b',
    surface: '#27272a',
    border: '#3f3f46',
    text: '#f4f4f5',
    muted: '#a1a1aa',
    accent: '#e05a47',
  },
  'Smeraldo & Oro': {
    bg: '#111c18',
    surface: '#1c2d27',
    border: '#2a4339',
    text: '#e6f0ec',
    muted: '#9fb8ad',
    accent: '#d4af37',
  },
};

export const DEFAULT_DECK_BUTTONS: DeckButton[] = [
  { id: 'browser', label: 'Browser Web', type: 'url', value: 'https://google.com' },
  { id: 'github', label: 'GitHub', type: 'url', value: 'https://github.com' },
  { id: 'youtube', label: 'YouTube', type: 'url', value: 'https://www.youtube.com' },
  { id: 'termux', label: 'Terminale Termux', type: 'cmd', value: 'am start -n com.termux/.app.TermuxActivity' },
  { id: 'temps', label: 'Sensori Root', type: 'cmd', value: 'su -c "head -n 1 /sys/class/thermal/thermal_zone*/temp"' },
  { id: 'wakelock', label: 'Termux Wake Lock', type: 'cmd', value: 'termux-wake-lock' },
];

export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/** Pick high-contrast foreground text color for any accent background hex. */
export function getContrastForeground(hex: string): string {
  if (!HEX_COLOR_RE.test(hex)) return '#1e222a';
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const lum = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b);
  return L > 0.4 ? '#14171d' : '#f8fafc';
}

export function applyThemeToRoot(theme: ThemePalette): void {
  const root = document.documentElement;
  root.style.setProperty('--db-bg', theme.bg);
  root.style.setProperty('--db-surface', theme.surface);
  root.style.setProperty('--db-border', theme.border);
  root.style.setProperty('--db-text', theme.text);
  root.style.setProperty('--db-muted', theme.muted);
  root.style.setProperty('--db-accent', theme.accent);
  root.style.setProperty('--db-accent-fg', getContrastForeground(theme.accent));

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme.bg);
  }
}

export function isValidExternalUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}
