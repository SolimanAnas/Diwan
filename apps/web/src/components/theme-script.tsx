/**
 * Applies the reader's appearance preferences before first paint, so there is
 * no flash of the wrong theme. Preferences live in localStorage; when they are
 * missing or storage is unavailable, CSS falls back to the system theme.
 */
export const THEME_STORAGE_KEY = 'appearance.theme';
export const VERSE_SIZE_STORAGE_KEY = 'appearance.verseSize';

const script = `(() => {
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

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
