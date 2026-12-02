/** The path the site is served under ('/Diwan' on GitHub Pages). Next's Link adds it itself. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** A path for things Next does not prefix: plain URLs, fetch, the service worker. */
export function withBase(path: string): string {
  return `${BASE_PATH}${path}`;
}

/** The full app (feed, duels, accounts), when one is deployed. */
export const FULL_APP_URL = process.env.NEXT_PUBLIC_FULL_APP_URL || null;
