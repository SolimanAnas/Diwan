'use client';

import { useEffect, useRef, useState } from 'react';
import {
  cancelSqliteInstall,
  fetchRemoteManifest,
  getSqliteStatus,
  useSqliteStatus,
  installFullSqliteLibrary,
  removeFullSqliteLibrary,
  subscribeSqliteProgress,
  type SqliteManifest,
  type SqliteProgress,
} from '@workspace/archive-client';
import { Button } from '@/components/ui/button';
import { formatInteger } from '@/lib/format';

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** iPhone/iPad Safari (including iPadOS reporting itself as a Mac) not running as an installed app. */
function isLikelyIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ios =
    /iP(hone|ad|od)/u.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches;
  return ios && !standalone;
}

const PHASE_LABELS: Record<SqliteProgress['phase'], string> = {
  downloading: 'جارٍ تحميل الأرشيف المضغوط…',
  verifying: 'جارٍ التحقق من البصمة (SHA-256)…',
  decompressing: 'جارٍ فك الضغط وبناء قاعدة البيانات المحلية…',
  activating: 'جارٍ تفعيل الأرشيف…',
};

/**
 * Download, update and remove the full offline archive (over a million verses).
 * The archive is read-only and lives in this browser only; the curated library
 * on the server is unchanged. Everything in it is unreviewed unless marked.
 */
export function ArchivePanel() {
  const status = useSqliteStatus();
  const [manifest, setManifest] = useState<SqliteManifest | null>(null);
  const [progress, setProgress] = useState<SqliteProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<SqliteManifest | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeSqliteProgress((next) => {
      if (active) setProgress(next);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  async function run(task: () => Promise<void>, fallback: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error ? err.message : fallback);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  const download = (override?: SqliteManifest) =>
    run(async () => {
      setConfirming(null);
      await installFullSqliteLibrary(override);
      setManifest(null);
      setNotice('تم تثبيت الأرشيف الكامل. بياناتك ومحفوظاتك كما هي.');
    }, 'تعذّر تحميل قاعدة البيانات.');

  /** Show the real download size first; nothing is fetched until the reader confirms. */
  const askToDownload = () =>
    run(async () => {
      setConfirming(await fetchRemoteManifest());
    }, 'تعذّر جلب بيانات الإصدار.');

  const checkUpdate = () =>
    run(async () => {
      const remote = await fetchRemoteManifest();
      setManifest(remote);
      if (status?.installed && status.version === remote.version) {
        setNotice('لديك أحدث إصدار من الأرشيف.');
      }
    }, 'تعذّر التحقق من التحديثات.');

  const remove = () =>
    run(async () => {
      await removeFullSqliteLibrary();
      setNotice('تم حذف الأرشيف المحلي. عادت المكتبة إلى النسخة الأساسية الموثّقة.');
    }, 'تعذّر حذف الأرشيف المحلي.');

  if (!status) {
    return <p className="text-sm text-ink-soft">جارٍ فحص التخزين المحلي…</p>;
  }

  const pct =
    progress && progress.totalBytes > 0
      ? Math.min(100, Math.round((progress.downloadedBytes / progress.totalBytes) * 100))
      : 0;
  const counts = status.counts;

  return (
    <div className="space-y-4" data-testid="archive-panel">
      <div className="flex items-center gap-3">
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm text-ink">
            {status.installed && !status.damaged && counts
              ? `مُثبّتة: ${formatInteger(counts.verses)} بيت · ${formatInteger(counts.poems)} قصيدة · ${formatInteger(counts.poets)} شاعر`
              : 'أكثر من مليون بيت على جهازك، تبحث فيها بلا إنترنت.'}
          </p>
          <p className="text-xs text-ink-soft">
            أبيات الأرشيف للقراءة والمشاركة، والنشر للموثّق فقط.
          </p>
        </div>
      </div>

      {status.damaged ? (
        <p
          role="alert"
          className="rounded-(--radius-control) border border-danger/40 bg-paper p-3 text-sm text-danger"
        >
          {status.reason ?? 'الأرشيف المحلي غير صالح.'} عادت المكتبة إلى النسخة الموثّقة. يمكنك إعادة
          التحميل.
        </p>
      ) : null}

      {status.temporarilyUnavailable ? (
        <div className="space-y-2">
          <p role="status" className="text-sm text-ink-soft">
            {status.unsupportedReason}
          </p>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await getSqliteStatus();
              }, 'تعذّر فتح الأرشيف المحلي.')
            }
          >
            أعد المحاولة
          </Button>
        </div>
      ) : !status.supported ? (
        <p className="rounded-(--radius-control) border border-line bg-paper p-3 text-sm text-ink-soft">
          {status.unsupportedReason ??
            'التخزين المحلي المتقدم غير متاح في هذا المتصفح. تعمل المكتبة الموثّقة كالمعتاد.'}
        </p>
      ) : busy && progress ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3 text-xs text-ink-soft">
            <span>{PHASE_LABELS[progress.phase]}</span>
            <span className="tabular-nums" dir="ltr">
              {formatMb(progress.downloadedBytes)} / {formatMb(progress.totalBytes)} ({pct}%)
            </span>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-line/60"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full bg-action transition-[width] duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
          {progress.phase === 'downloading' ? (
            <Button variant="secondary" onClick={() => void cancelSqliteInstall()}>
              إيقاف مؤقت
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {!status.installed || status.damaged ? (
            <Button onClick={() => void askToDownload()} disabled={busy}>
              {busy ? 'جارٍ التحضير…' : 'تحميل الأرشيف'}
            </Button>
          ) : (
            <div className="grid w-full grid-cols-2 gap-2.5">
              <Button variant="secondary" onClick={() => void checkUpdate()} disabled={busy}>
                التحقق من التحديثات
              </Button>
              <button
                type="button"
                onClick={() => void remove()}
                disabled={busy}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-(--radius-control) border border-danger/35 bg-danger/8 px-3 text-sm font-medium text-danger transition-colors hover:bg-danger/14 disabled:opacity-50"
              >
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="size-4 fill-none stroke-current"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12h10l1-12M9 7V4h6v3" />
                </svg>
                حذف الأرشيف المحلي
              </button>
            </div>
          )}
        </div>
      )}

      {confirming && !busy ? (
        <div className="space-y-3 rounded-(--radius-control) border border-gilt/50 bg-paper p-3 text-sm">
          <p>
            حجم التحميل{' '}
            <strong className="tabular-nums">{formatMb(confirming.compressedBytes)}</strong>، ويشغل
            نحو <strong className="tabular-nums">{formatMb(confirming.uncompressedBytes)}</strong>{' '}
            بعد التثبيت. الأفضل على Wi‑Fi، ويُستأنف إن انقطع.
          </p>
          {isLikelyIos() ? (
            <p className="text-ink-soft">
              على iPhone قد يحذف Safari البيانات غير المستخدمة؛ أضف ديوان إلى الشاشة الرئيسية للحفاظ
              عليه.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => void download(confirming)}>ابدأ التحميل</Button>
            <Button variant="quiet" onClick={() => setConfirming(null)}>
              لاحقًا
            </Button>
          </div>
        </div>
      ) : null}

      {manifest && status.installed && manifest.version !== status.version ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-(--radius-control) border border-gilt/50 bg-paper p-3 text-sm">
          <span>
            يتوفر إصدار أحدث ({manifest.version} · {formatMb(manifest.compressedBytes)})
          </span>
          <Button onClick={() => void download(manifest)} disabled={busy}>
            تحديث الآن
          </Button>
        </div>
      ) : null}

      {notice ? (
        <p role="status" className="text-sm text-ink-soft">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Mounts the archive panel only once its surrounding <details> has been opened, so
 * the SQLite worker and WASM runtime (about 1 MB) are never fetched for readers
 * who never look at the download section.
 */
export function LazyArchivePanel() {
  const anchor = useRef<HTMLDivElement>(null);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    const details = anchor.current?.closest('details');
    if (!details) {
      setArmed(true);
      return;
    }
    if (details.open) {
      setArmed(true);
      return;
    }
    const onToggle = () => {
      if (details.open) setArmed(true);
    };
    details.addEventListener('toggle', onToggle);
    return () => details.removeEventListener('toggle', onToggle);
  }, []);

  return <div ref={anchor}>{armed ? <ArchivePanel /> : null}</div>;
}

export function ArchiveLibrarySummary() {
  const status = useSqliteStatus(false);
  const installed = status?.installed && !status.damaged;
  return (
    <span className="min-w-0 flex-1">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-verse text-xl font-bold">المكتبة دون اتصال</span>
        {installed ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-success/12 px-2 py-0.5 text-xs font-semibold text-success">
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              className="size-3 fill-none stroke-current"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m3.5 8.5 3 3 6-7" />
            </svg>
            مُثبّتة
          </span>
        ) : null}
      </span>
      <span className="mt-0.5 block text-sm text-ink-soft">
        {installed
          ? 'الأرشيف جاهز للبحث دون إنترنت'
          : status?.temporarilyUnavailable
            ? 'تعذّر فتح الأرشيف مؤقتًا'
            : 'اقرأ وابحث بلا إنترنت'}
      </span>
    </span>
  );
}
