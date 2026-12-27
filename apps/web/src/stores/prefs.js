import { create } from 'zustand';

// User interface preferences: colour theme and language. Both persist to
// localStorage and are applied to <html> immediately (also by an inline script
// in index.html, so there is no flash of the wrong theme before React mounts).
// The server never needs these — they are purely how this device shows the app.
const STORAGE_KEY = 'sp-prefs';

export const THEMES = ['light', 'dark', 'system'];
export const LANGS = ['en', 'hi'];

function systemPrefersDark() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

/** Resolve 'system' to the actual light/dark the OS asks for. */
export function effectiveTheme(theme) {
  return theme === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : theme;
}

function loadPersisted() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      // Light is the default for new users (matches the reference design); an
      // existing saved choice (including 'system' or 'dark') is always kept.
      theme: THEMES.includes(parsed.theme) ? parsed.theme : 'light',
      lang: LANGS.includes(parsed.lang) ? parsed.lang : 'en',
    };
  } catch {
    return { theme: 'light', lang: 'en' };
  }
}

/** Reflect the preferences onto <html>: the .dark class, lang attribute and
 *  the Devanagari font class. Safe to call before React has mounted. */
export function applyPrefs({ theme, lang }) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', effectiveTheme(theme) === 'dark');
  root.classList.toggle('lang-hi', lang === 'hi');
  root.setAttribute('lang', lang);
}

function persist(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage unavailable (private mode / quota) — preferences just won't persist.
  }
}

const initial = loadPersisted();
applyPrefs(initial);

export const usePrefs = create((set, get) => ({
  theme: initial.theme,
  lang: initial.lang,

  setTheme(theme) {
    if (!THEMES.includes(theme)) return;
    const next = { theme, lang: get().lang };
    persist(next);
    applyPrefs(next);
    set({ theme });
  },

  setLang(lang) {
    if (!LANGS.includes(lang)) return;
    const next = { theme: get().theme, lang };
    persist(next);
    applyPrefs(next);
    set({ lang });
  },
}));

// Keep a 'system' theme honest when the OS flips light/dark while the app is open.
if (typeof window !== 'undefined' && window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    const { theme, lang } = usePrefs.getState();
    if (theme === 'system') applyPrefs({ theme, lang });
  });
}
