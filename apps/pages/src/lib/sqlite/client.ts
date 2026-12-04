'use client';

import { withBase } from '@/lib/paths';
import { getSqliteArchiveUrl, getSqliteManifestUrl, type SqliteManifest } from './config';

export interface SqliteStatus {
  supported: boolean;
  installed: boolean;
  version?: string;
  installedAt?: string;
  counts?: { poets: number; poems: number; verses: number };
  unsupportedReason?: string;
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

function ensureWorker(): Worker {
  if (worker) return worker;
  const instance = new Worker(withBase('/diwan-sqlite-worker.js'), { type: 'module' });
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
    return { supported: false, installed: false, unsupportedReason: 'Web Workers غير مدعومة.' };
  }
  if (!navigator.storage?.getDirectory || typeof DecompressionStream === 'undefined') {
    return {
      supported: false,
      installed: false,
      unsupportedReason:
        'التخزين المحلي المتقدم (OPFS) غير متاح في هذا المتصفح أو في التصفح الخاص.',
    };
  }
  initPromise ??= callWorker<SqliteStatus>('init', {
    basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? '',
  }).catch((err: unknown) => {
    initPromise = null;
    return {
      supported: false,
      installed: false,
      unsupportedReason: err instanceof Error ? err.message : 'تعذّر تهيئة SQLite المحلي.',
    };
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

  const status: SqliteStatus = {
    supported: true,
    installed: true,
    version: installed.version,
    installedAt: installed.installedAt,
    counts: installed.counts,
  };
  initPromise = Promise.resolve(status);
  return status;
}

export async function cancelSqliteInstall(): Promise<void> {
  await callWorker('cancel');
}

export async function removeFullSqliteLibrary(): Promise<SqliteStatus> {
  await callWorker('remove');
  const status: SqliteStatus = { supported: true, installed: false };
  initPromise = Promise.resolve(status);
  return status;
}

export async function querySqliteSearch(params: {
  qNorm?: string;
  exact?: boolean;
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
      eraName: string | null;
      deathYearAh: number | null;
      deathYearCe: number | null;
      poemCount: number;
    }[];
  }>('facets');
}

export async function querySqlitePoet(slug: string) {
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
  } | null>('poet', { slug });
}

export async function querySqlitePoem(slug: string) {
  return callWorker<{
    poem: {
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
