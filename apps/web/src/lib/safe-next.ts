/**
 * The `next` value that sign-in and onboarding send people on to: a path on this site, or null.
 *
 * Browsers drop tabs and line breaks when they read a URL, so `/<TAB>/evil.com` becomes
 * `//evil.com` and leaves the site even though it starts with a single slash. The value is
 * therefore refused if it holds any control character or backslash, and then parsed against a
 * dummy origin to prove it stays on it.
 */
export function safeNextPath(value: string | string[] | undefined | null): string | null {
  const next = Array.isArray(value) ? value[0] : value;
  if (!next || !next.startsWith('/') || next.startsWith('//')) return null;
  for (const char of next) {
    const code = char.charCodeAt(0);
    if (code <= 0x1f || code === 0x7f || char === '\\') return null;
  }
  try {
    const base = 'https://site.invalid';
    if (new URL(next, base).origin !== base) return null;
  } catch {
    return null;
  }
  return next;
}
