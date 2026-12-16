'use client';

import { useEffect, useSyncExternalStore } from 'react';
import {
  DEFAULT_HOSTING,
  getSqliteArchiveUrl,
  getSqliteManifestUrl,
  type ArchiveHosting,
  type SqliteManifest,
} from './config';

import { POET_ERA_CORRECTIONS, POET_ERAS } from './poet-eras';

export interface SqliteStatus {
  supported: boolean;
  installed: boolean;
  version?: string;
  installedAt?: string;
  counts?: { poets: number; poems: number; verses: number };
  unsupportedReason?: string;
  /** A transient storage or worker failure says nothing about installation. */
  temporarilyUnavailable?: boolean;
  /** The stored archive failed validation (evicted, truncated, newer schema); curated results are used instead. */
  damaged?: boolean;
  reason?: string;
}

export interface SqliteProgress {
  phase: 'downloading' | 'verifying' | 'decompressing' | 'activating';
  downloadedBytes: number;
  totalBytes: number;
}

type ProgressListener = (progress: SqliteProgress) => void;

let worker: Worker | null = null;
let initPromise: Promise<SqliteStatus> | null = null;
let nextId = 1;
const pending = new Map<
  number,
  { resolve: (value: unknown) => void; reject: (err: Error) => void }
>();
const progressListeners = new Set<ProgressListener>();
const statusListeners = new Set<(status: SqliteStatus) => void>();
let latestStatus: SqliteStatus | null = null;
let hosting: ArchiveHosting = DEFAULT_HOSTING;

/**
 * Tell the client where the app serves the worker and the WASM files. Call once,
 * before the first use, when the app is not at the domain root.
 */
export function configureArchive(next: Partial<ArchiveHosting>): void {
  hosting = { ...hosting, ...next };
}

/** Name of the cookie that hints the server this browser holds a usable archive. */
export const ARCHIVE_HINT_COOKIE = 'diwan-archive';

/**
 * The cookie is only a hint so the server can skip rendering curated results the
 * browser will replace. It is never proof: it is set and cleared from the real,
 * validated status the worker reports, and the client re-validates on every start.
 */
function writeArchiveHint(active: boolean) {
  try {
    document.cookie = active
      ? `${ARCHIVE_HINT_COOKIE}=1; Path=/; Max-Age=31536000; SameSite=Lax`
      : `${ARCHIVE_HINT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
  } catch {
    // Cookies unavailable: the hint is optional.
  }
}

function emitStatus(status: SqliteStatus) {
  latestStatus = status;
  if (!status.temporarilyUnavailable) writeArchiveHint(status.installed && !status.damaged);
  for (const listener of statusListeners) listener(status);
}

export function subscribeSqliteStatus(listener: (status: SqliteStatus) => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

export function useSqliteStatus(check = true): SqliteStatus | null {
  const status = useSyncExternalStore(
    subscribeSqliteStatus,
    () => latestStatus,
    () => null,
  );
  useEffect(() => {
    if (check) void getSqliteStatus();
  }, [check]);
  return status;
}

function ensureWorker(): Worker {
  if (worker) return worker;
  const instance = new Worker(hosting.workerUrl, { type: 'module' });
  instance.onmessage = (event: MessageEvent) => {
    const data = event.data as
      | { type: 'progress'; payload: SqliteProgress }
      | { id: number; ok: boolean; result?: unknown; error?: string };
    if ('type' in data && data.type === 'progress') {
      for (const listener of progressListeners) listener(data.payload);
      return;
    }
    if (!('id' in data)) return;
    const slot = pending.get(data.id);
    if (!slot) return;
    pending.delete(data.id);
    if (data.ok) slot.resolve(data.result);
    else slot.reject(new Error(data.error ?? 'SQLite worker error'));
  };
  instance.onerror = (err) => {
    for (const slot of pending.values()) {
      slot.reject(new Error(err.message || 'Worker crashed'));
    }
    pending.clear();
    instance.terminate();
    worker = null;
    initPromise = null;
  };
  worker = instance;
  return instance;
}

function callWorker<T>(method: string, params?: unknown): Promise<T> {
  const w = ensureWorker();
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, {
      resolve: resolve as (value: unknown) => void,
      reject,
    });
    w.postMessage({ id, method, params });
  });
}

export function subscribeSqliteProgress(listener: ProgressListener): () => void {
  progressListeners.add(listener);
  return () => progressListeners.delete(listener);
}

export async function getSqliteStatus(): Promise<SqliteStatus> {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    const status = {
      supported: false,
      installed: false,
      unsupportedReason: 'Web Workers غير مدعومة.',
    };
    if (typeof window !== 'undefined') emitStatus(status);
    return status;
  }
  if (!navigator.storage?.getDirectory || typeof DecompressionStream === 'undefined') {
    const status = {
      supported: false,
      installed: false,
      unsupportedReason:
        'التخزين المحلي المتقدم (OPFS) غير متاح في هذا المتصفح أو في التصفح الخاص.',
    };
    emitStatus(status);
    return status;
  }
  initPromise ??= Promise.resolve()
    .then(() =>
      callWorker<SqliteStatus>('init', {
        basePath: hosting.basePath,
        poetEraCorrections: POET_ERA_CORRECTIONS,
        poetEras: POET_ERAS,
      }),
    )
    .then((st) => {
      emitStatus(st);
      return st;
    })
    .catch((err: unknown) => {
      initPromise = null;
      const fallback: SqliteStatus = {
        supported: false,
        installed: false,
        temporarilyUnavailable: true,
        unsupportedReason:
          err instanceof Error &&
          /نافذة أخرى|createSyncAccessHandle|NoModificationAllowedError/i.test(err.message)
            ? 'الأرشيف المحلي قيد الاستخدام في نافذة أخرى. أغلقها أو انتظر قليلًا ثم أعد المحاولة.'
            : 'تعذّر فتح الأرشيف المحلي مؤقتًا. حاول مجددًا.',
      };
      emitStatus(fallback);
      return fallback;
    });
  return initPromise;
}

export async function fetchRemoteManifest(): Promise<SqliteManifest> {
  const res = await fetch(getSqliteManifestUrl(), { cache: 'no-store' });
  if (!res.ok) throw new Error(`تعذّر جلب بيانات الإصدار (${res.status}).`);
  return (await res.json()) as SqliteManifest;
}

export async function installFullSqliteLibrary(manifest?: SqliteManifest): Promise<SqliteStatus> {
  const target = manifest ?? (await fetchRemoteManifest());
  const archiveUrl = getSqliteArchiveUrl(target.compressedFile);
  const installed = await callWorker<{
    version: string;
    installedAt: string;
    counts: { poets: number; poems: number; verses: number };
  }>('install', { manifest: target, archiveUrl });

  // Ask the browser not to evict the archive under storage pressure. Best effort:
  // some browsers decide on their own (Safari, for one).
  void navigator.storage?.persist?.().catch(() => undefined);

  const status: SqliteStatus = {
    supported: true,
    installed: true,
    version: installed.version,
    installedAt: installed.installedAt,
    counts: installed.counts,
  };
  initPromise = Promise.resolve(status);
  emitStatus(status);
  return status;
}

export async function cancelSqliteInstall(): Promise<void> {
  await callWorker('cancel');
}

export async function removeFullSqliteLibrary(): Promise<SqliteStatus> {
  await callWorker('remove');
  const status: SqliteStatus = { supported: true, installed: false };
  initPromise = Promise.resolve(status);
  emitStatus(status);
  return status;
}

export async function querySqliteSearch(params: {
  qNorm?: string;
  exact?: boolean;
  wordPatterns?: string[][];
  phraseVariants?: string[];
  relaxedWordPatterns?: string[][];
  era?: string;
  meter?: string;
  rhyme?: string;
  start?: string;
  poet?: string;
  verified?: boolean;
  page?: number;
  pageSize?: number;
}) {
  return callWorker<{
    total: number;
    hasMore: boolean;
    /** The phrase matched nothing, so the hits contain its words in any order. */
    relaxedWords?: boolean;
    hits: {
      id: string;
      sadr: string;
      ajuz: string | null;
      position: number;
      sourceLine: number | null;
      poemSlug: string;
      poemTitle: string | null;
      verificationStatus: string;
      poetSlug: string | null;
      poetName: string | null;
      meterName: string | null;
    }[];
  }>('search', params);
}

export interface ArchiveVerseSource {
  poemSlug: string;
  poemTitle: string | null;
  position: number;
  poetSlug: string | null;
  poetName: string | null;
  disputed: boolean;
}

export function querySqliteExactVerseSource(qNorm: string) {
  return callWorker<ArchiveVerseSource | null>('exactVerseSource', { qNorm });
}

export async function querySqliteFacets() {
  return callWorker<{
    eras: { slug: string; nameAr: string }[];
    meters: { slug: string; nameAr: string; verseCount: number }[];
    rhymes: { letter: string; verseCount: number }[];
    popularRhymes: { letter: string; verseCount: number }[];
    starts: { letter: string; verseCount: number }[];
    popularStarts: { letter: string; verseCount: number }[];
    poets: {
      slug: string;
      nameAr: string;
      eraSlug: string | null;
      eraName: string | null;
      eraOrder: number | null;
      meterSlugs: string[];
      deathYearAh: number | null;
      deathYearCe: number | null;
      poemCount: number;
    }[];
  }>('facets');
}

export async function querySqlitePoet(slug: string, page = 1) {
  return callWorker<{
    poet: {
      slug: string;
      nameAr: string;
      fullNameAr: string | null;
      eraName: string | null;
      birthYearAh: number | null;
      deathYearAh: number | null;
      birthYearCe: number | null;
      deathYearCe: number | null;
    };
    poems: {
      slug: string;
      titleAr: string | null;
      meterName: string | null;
      rhymeLetter: string | null;
      completeness: string;
      verificationStatus: string;
      verseCount: number;
      firstSadr: string;
      firstAjuz: string | null;
    }[];
    total: number;
    hasMore: boolean;
  } | null>('poet', { slug, page });
}

export async function querySqlitePoem(slug: string) {
  return callWorker<{
    poem: {
      /** The poem's id in the main library (needed to save it). */
      uuid: string;
      slug: string;
      titleAr: string | null;
      meterName: string | null;
      rhymeLetter: string | null;
      completeness: string;
      poetSlug: string | null;
      poetName: string | null;
      eraName: string | null;
      sourceTitle: string;
      sourceUrl: string | null;
      sourceLicense: string | null;
      sourceLocator: string | null;
      textOrigin: string;
      rightsStatus: string;
      rightsNote: string | null;
      attributionConfidence: string;
      verificationStatus: string;
      verifiedAt: string | null;
      editorialNote: string | null;
    };
    verses: {
      id: string;
      position: number;
      sourceLine: number | null;
      sadr: string;
      ajuz: string | null;
    }[];
  } | null>('poem', { slug });
}
