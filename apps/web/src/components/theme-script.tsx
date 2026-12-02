/**
 * Applies the reader's appearance preferences before first paint, so there is
 * no flash of the wrong theme. Preferences live in localStorage; when they are
 * missing or storage is unavailable, CSS falls back to the system theme.
 *
 * The root layout injects this through next/script with the beforeInteractive
 * strategy (a raw <script> element makes React warn when the layout re-renders
 * on the client).
 */
export const THEME_STORAGE_KEY = 'appearance.theme';
export const VERSE_SIZE_STORAGE_KEY = 'appearance.verseSize';

export const themeScript = `(() => {
  try {
    const root = document.documentElement;
    const pref = localStorage.getItem('${THEME_STORAGE_KEY}') || 'system';
    const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    if (pref !== 'system') root.dataset.theme = pref;
    else root.dataset.theme = dark ? 'dark' : 'light';
    const size = localStorage.getItem('${VERSE_SIZE_STORAGE_KEY}');
    if (size === 's' || size === 'l' || size === 'xl') root.dataset.verseSize = size;
  } catch {}
})();`;
