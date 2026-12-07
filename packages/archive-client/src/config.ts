/**
 * Where the read-only SQLite archive is published. Defaults to the public URL of
 * the Cloudflare R2 bucket `diwan-archive` (CORS and HTTP Range enabled).
 * Override with NEXT_PUBLIC_SQLITE_BASE_URL (a custom domain, another CDN).
 * Nothing here is secret: the bucket is public read-only and the app holds no
 * R2 credentials for it.
 */
export const DEFAULT_SQLITE_BASE_URL = 'https://pub-a51d15bcf2be4351a5bade718cc2cdd0.r2.dev';

export function getSqliteBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SQLITE_BASE_URL?.trim();
  return (configured || DEFAULT_SQLITE_BASE_URL).replace(/\/+$/u, '');
}

export function getSqliteManifestUrl(): string {
  return `${getSqliteBaseUrl()}/diwan-manifest.json`;
}

export function getSqliteArchiveUrl(compressedFile = 'diwan.db.gz'): string {
  return `${getSqliteBaseUrl()}/${compressedFile}`;
}

export interface SqliteManifest {
  schemaVersion: number;
  version: string;
  generatedAt: string;
  dbFile: string;
  compressedFile: string;
  sha256: string;
  compressedSha256: string;
  uncompressedBytes: number;
  compressedBytes: number;
  counts: {
    poets: number;
    poems: number;
    verses: number;
  };
}

/** The newest archive schema this client knows how to read. */
export const SUPPORTED_SCHEMA_VERSION = 1;

/** Where the app serves the worker and WASM runtime (set per app, see configureArchive). */
export interface ArchiveHosting {
  /** URL of diwan-sqlite-worker.js. */
  workerUrl: string;
  /** Prefix the worker uses to find /sqlite/*.mjs|wasm ('' for an app at the domain root). */
  basePath: string;
}

export const DEFAULT_HOSTING: ArchiveHosting = {
  workerUrl: '/diwan-sqlite-worker.js',
  basePath: '',
};
