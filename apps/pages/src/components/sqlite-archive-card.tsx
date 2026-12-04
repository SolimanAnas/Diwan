'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/button';
import { formatInteger } from '@/lib/format';
import {
  cancelSqliteInstall,
  fetchRemoteManifest,
  getSqliteStatus,
  installFullSqliteLibrary,
  removeFullSqliteLibrary,
  subscribeSqliteProgress,
  type SqliteProgress,
  type SqliteStatus,
} from '@/lib/sqlite/client';
import type { SqliteManifest } from '@/lib/sqlite/config';

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const PHASE_LABELS: Record<SqliteProgress['phase'], string> = {
  downloading: 'جارٍ تحميل الأرشيف المضغوط…',
  verifying: 'جارٍ التحقق من البصمة (SHA-256)…',
  decompressing: 'جارٍ فك الضغط وبناء قاعدة البيانات المحلية…',
  activating: 'جارٍ تفعيل الأرشيف…',
};

export function SqliteArchiveCard() {
  const [status, setStatus] = useState<SqliteStatus | null>(null);
  const [manifest, setManifest] = useState<SqliteManifest | null>(null);
  const [progress, setProgress] = useState<SqliteProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    getSqliteStatus().then((st) => {
      if (active) setStatus(st);
    });
    const unsub = subscribeSqliteProgress((p) => {
      if (active) setProgress(p);
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  async function handleDownload(overrideManifest?: SqliteManifest) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const next = await installFullSqliteLibrary(overrideManifest);
      setStatus(next);
      setManifest(null);
      setNotice('تم تثبيت الأرشيف الكامل بنجاح مع الحفاظ على بياناتك ومحفوظاتك.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تحميل قاعدة البيانات.');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function handleCheckUpdate() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const remote = await fetchRemoteManifest();
      setManifest(remote);
      if (status?.installed && status.version === remote.version) {
        setNotice('لديك أحدث إصدار من الأرشيف.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر التحقق من التحديثات.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const next = await removeFullSqliteLibrary();
      setStatus(next);
      setNotice(
        'تم حذف الأرشيف المحلي. بياناتك في «مكتبتي» محفوظة، وعادت المكتبة إلى النسخة الأساسية.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حذف الأرشيف المحلي.');
    } finally {
      setBusy(false);
    }
  }

  if (!status) return null;

  const pct =
    progress && progress.totalBytes > 0
      ? Math.min(100, Math.round((progress.downloadedBytes / progress.totalBytes) * 100))
      : 0;

  const isOpen = open || busy;

  return (
    <section
      aria-labelledby="sqlite-archive-heading"
      className="manuscript-frame overflow-hidden"
      data-testid="sqlite-archive-card"
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls="sqlite-archive-body"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full cursor-pointer items-center justify-between gap-3 p-5 text-start transition-colors hover:bg-paper/45 sm:p-6"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id="sqlite-archive-heading" className="font-verse text-2xl font-bold">
              المكتبة الكاملة دون اتصال (SQLite)
            </h2>
            {status.installed ? (
              <span className="rounded-full border border-gilt/50 bg-gilt/10 px-3 py-0.5 text-xs font-medium text-ink">
                مُفعّلة ({status.version})
              </span>
            ) : (
              <span className="rounded-full border border-line bg-paper px-3 py-0.5 text-xs text-ink-soft">
                +١ مليون بيت
              </span>
            )}
          </div>
          {!isOpen ? (
            <p className="mt-1 truncate text-sm text-ink-soft">
              {status.installed && status.counts
                ? `مُثبّتة محليًا (${formatInteger(status.counts.verses)} بيت · ${formatInteger(status.counts.poems)} قصيدة · ${formatInteger(status.counts.poets)} شاعر).`
                : 'اضغط للتحميل والقراءة دون اتصال.'}
            </p>
          ) : null}
        </div>

        <svg
          viewBox="0 0 16 16"
          aria-hidden="true"
          className={`size-4 shrink-0 text-ink-soft transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        >
          <path
            d="M3.5 6l4.5 4.5L12.5 6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {isOpen ? (
        <div
          id="sqlite-archive-body"
          className="border-t border-line/70 px-5 pt-4 pb-5 sm:px-6 sm:pb-6"
        >
          <p className="text-sm text-ink-soft">
            {status.installed && status.counts
              ? `مُثبّتة محليًا (${formatInteger(status.counts.verses)} بيت · ${formatInteger(status.counts.poems)} قصيدة · ${formatInteger(status.counts.poets)} شاعر).`
              : 'النسخة الأساسية تحوي ٣٬٣٤٥ بيتًا موثّقًا. يمكنك تحميل الأرشيف الكامل (+١ مليون بيت) في متصفحك للبحث والقراءة دون اتصال.'}
          </p>

          {!status.supported ? (
            <p className="mt-4 rounded-(--radius-control) border border-line bg-paper p-3 text-sm text-ink-soft">
              {status.unsupportedReason ??
                'التخزين المحلي المتقدم (OPFS) غير متاح في هذا المتصفح. ستستمر النسخة الأساسية بالعمل بشكل طبيعي.'}
            </p>
          ) : busy && progress ? (
            <div className="mt-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-ink-soft">
                <span>{PHASE_LABELS[progress.phase]}</span>
                <span className="tabular-nums">
                  {formatMb(progress.downloadedBytes)} / {formatMb(progress.totalBytes)} ({pct}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-line/60">
                <div
                  className="h-full bg-action transition-[width] duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>
              {progress.phase === 'downloading' ? (
                <Button
                  variant="secondary"
                  onClick={() => void cancelSqliteInstall()}
                  className="min-h-9 px-3 text-xs"
                >
                  إيقاف مؤقت / إلغاء
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              {!status.installed ? (
                <Button onClick={() => void handleDownload()} disabled={busy}>
                  {busy ? 'جارٍ التحضير…' : 'تحميل المكتبة الكاملة'}
                </Button>
              ) : (
                <>
                  <Link
                    href="/archive/"
                    className="inline-flex min-h-11 items-center rounded-(--radius-control) bg-action px-4 text-sm font-medium text-on-action transition-colors hover:bg-action/90"
                  >
                    تصفح الأرشيف الكامل
                  </Link>
                  <Button
                    variant="secondary"
                    onClick={() => void handleCheckUpdate()}
                    disabled={busy}
                  >
                    التحقق من التحديثات
                  </Button>
                  <Button variant="quiet" onClick={() => void handleRemove()} disabled={busy}>
                    حذف الأرشيف المحلي
                  </Button>
                </>
              )}
            </div>
          )}

          {manifest && status.installed && manifest.version !== status.version ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-(--radius-control) border border-gilt/50 bg-paper p-3 text-sm">
              <span>
                يتوفر إصدار أحدث ({manifest.version} · {formatMb(manifest.compressedBytes)})
              </span>
              <Button onClick={() => void handleDownload(manifest)} disabled={busy}>
                تحديث الآن
              </Button>
            </div>
          ) : null}

          {notice ? (
            <p role="status" className="mt-3 text-sm text-ink-soft">
              {notice}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="mt-3 text-sm text-danger">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
