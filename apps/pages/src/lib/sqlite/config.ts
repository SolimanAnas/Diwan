/**
 * Configurable hosting layer for the read-only SQLite archive distribution.
 * Defaults to the Cloudflare R2 bucket `diwan-archive` (public r2.dev URL, with a
 * CORS policy for the GitHub Pages origin and HTTP Range). GitHub Releases cannot
 * be used: its download redirect has no CORS headers. Override
 * NEXT_PUBLIC_SQLITE_BASE_URL to move to a custom domain or another CDN.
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
