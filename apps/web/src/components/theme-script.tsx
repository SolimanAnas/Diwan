import { getBrand } from '@workspace/brand';

/**
 * Applies the reader's appearance preferences before first paint, so there is
 * no flash of the wrong theme. Preferences live in localStorage; when they are
 * missing or storage is unavailable, the app shows the Warm theme.
 *
 * The root layout injects this through next/script with the beforeInteractive
 * strategy (a raw <script> element makes React warn when the layout re-renders
 * on the client).
 */
export const THEME_STORAGE_KEY = 'appearance.theme';
export const VERSE_SIZE_STORAGE_KEY = 'appearance.verseSize';

const paper = getBrand().themes;

/**
 * `warm` is the default. `system` follows the device: dark when it is dark,
 * Warm otherwise. Anything else stored (or nothing) means Warm.
 */
export const themeScript = `(() => {
  try {
    const root = document.documentElement;
    const stored = localStorage.getItem('${THEME_STORAGE_KEY}');
    let theme = 'warm';
    if (stored === 'light' || stored === 'dark') theme = stored;
    else if (stored === 'system' && matchMedia('(prefers-color-scheme: dark)').matches) theme = 'dark';
    root.dataset.theme = theme;
    const colors = { warm: '${paper.warm.paper}', light: '${paper.light.paper}', dark: '${paper.dark.paper}' };
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', colors[theme]);
    const size = localStorage.getItem('${VERSE_SIZE_STORAGE_KEY}');
    if (size === 's' || size === 'l' || size === 'xl') root.dataset.verseSize = size;
  } catch {}
})();`;
