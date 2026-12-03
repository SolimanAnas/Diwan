/**
 * Configurable hosting layer for the read-only SQLite archive distribution.
 * Defaults to GitHub Releases; override NEXT_PUBLIC_SQLITE_BASE_URL to migrate
 * to Cloudflare R2 or another CDN without code changes.
 */
export const DEFAULT_SQLITE_BASE_URL =
  'https://github.com/SolimanAnas/Diwan/releases/latest/download';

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
