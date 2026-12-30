/*
 * Two policies, set for every page by next.config.ts.
 *
 * The enforced one holds only rules nothing in the app depends on. The full one is in report-only
 * mode: browsers log what it would block, without blocking it. It still allows inline scripts,
 * because pages are built ahead of time and cannot carry a per-request nonce; it does stop scripts
 * from other sites, and data being sent to them.
 */
const TASMEE_MODEL = 'https://pub-cc0cb21aa3184d36978638448759d480.r2.dev';
const ARCHIVE = 'https://pub-a51d15bcf2be4351a5bade718cc2cdd0.r2.dev';

type Env = Record<string, string | undefined>;

/** The origin of a configured address, or the default when unset or not an address. */
function origin(value: string | undefined, fallback: string): string {
  try {
    return value?.trim() ? new URL(value.trim()).origin : fallback;
  } catch {
    return fallback;
  }
}

export const ENFORCED_POLICY = [
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export function fullPolicy(env: Env): string {
  const development = env.NODE_ENV === 'development';
  const connect = [
    "'self'",
    // The offline library and the on-device recogniser's model, downloaded on request.
    origin(env.NEXT_PUBLIC_SQLITE_BASE_URL, ARCHIVE),
    origin(env.NEXT_PUBLIC_TASMEE_MODEL_URL, TASMEE_MODEL),
    ...(development ? ['ws:'] : []),
  ];
  return [
    "default-src 'self'",
    // WebAssembly: SQLite and the recogniser. blob: is the recorder's audio worklet.
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:${development ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    // blob: and data: are previews of pictures not sent yet, and drawn ornaments.
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "media-src 'self' blob:",
    `connect-src ${connect.join(' ')}`,
    "worker-src 'self' blob:",
    "frame-src 'none'",
    ENFORCED_POLICY,
  ].join('; ');
}
