'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useId, useRef, useState, type ReactNode } from 'react';

const COVER_WIDTH = 1500;
const COVER_RATIO = 3; // width : height
const COVER_MAX_BYTES = 600_000;

/** Crop to a 3:1 band around the middle and shrink in the browser (JPEG <= 600 KB). */
async function shrinkCover(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  let sw = bitmap.width;
  let sh = Math.max(1, Math.round(sw / COVER_RATIO));
  if (sh > bitmap.height) {
    sh = bitmap.height;
    sw = Math.max(1, Math.round(sh * COVER_RATIO));
  }
  const sx = Math.floor((bitmap.width - sw) / 2);
  const sy = Math.floor((bitmap.height - sh) / 2);

  let width = Math.min(COVER_WIDTH, sw);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const height = Math.max(1, Math.round(width / COVER_RATIO));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, width, height);
    for (const quality of [0.86, 0.72, 0.6]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', quality),
      );
      if (blob && blob.size <= COVER_MAX_BYTES) {
        bitmap.close();
        return blob;
      }
    }
    width = Math.max(480, Math.round(width * 0.75));
  }
  bitmap.close();
  throw new Error('too-large');
}

const row =
  'flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-start text-sm hover:bg-surface disabled:opacity-60';

function EditIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path d="m4 16 13-13q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM15 5l4 4" />
    </svg>
  );
}

export function ProfileCover({
  displayName,
  initialCoverUrl,
  editable = false,
  children,
}: {
  displayName: string;
  initialCoverUrl: string | null;
  editable?: boolean;
  children: ReactNode;
}) {
  const panelId = useId();
  const [editing, setEditing] = useState(false);
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [coverUrl, setCoverUrl] = useState(initialCoverUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onPick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const body = new FormData();
      body.set('image', await shrinkCover(file), 'cover.jpg');
      const response = await fetch('/api/profile-cover', { method: 'POST', body });
      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        coverUrl?: string;
        message?: string;
      } | null;
      if (!response.ok || !result?.ok || !result.coverUrl) {
        setError(result?.message ?? 'تعذّر حفظ الغلاف.');
        return;
      }
      setCoverUrl(result.coverUrl);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error && err.message === 'too-large'
          ? 'حجم الصورة كبير جدًا بعد الضغط.'
          : 'تعذّر قراءة الصورة. اختر صورة JPG أو PNG أو WebP.',
      );
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  async function onRemove() {
    if (!window.confirm('هل تريد إزالة غلاف ملفك الشخصي؟')) return;
    setError(null);
    setBusy(true);
    try {
      const response = await fetch('/api/profile-cover', { method: 'DELETE' });
      if (!response.ok) {
        setError('تعذّرت إزالة الغلاف.');
        return;
      }
      setCoverUrl(null);
      router.refresh();
    } catch {
      // Offline or the request failed: keep the cover and say so.
      setError('تعذّرت إزالة الغلاف.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="-mx-4 -mt-4 mb-5 overflow-hidden border-b border-gilt/60 rounded-t-(--radius-sheet) sm:-mx-6 sm:-mt-6 sm:mb-6">
        {coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- our own picture route, already shrunk
          <img
            src={coverUrl}
            alt={`غلاف ملف ${displayName}`}
            width={1500}
            height={500}
            className="aspect-[3/1] h-auto w-full bg-paper object-cover"
            data-testid="profile-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="h-16 bg-[radial-gradient(circle_at_20%_120%,color-mix(in_srgb,var(--color-gilt)_30%,transparent),transparent_55%),linear-gradient(120deg,color-mix(in_srgb,var(--color-rubric)_14%,transparent),color-mix(in_srgb,var(--color-gilt)_18%,transparent))] sm:h-20"
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:gap-5">
        {children}
        {editable && (
          <button
            type="button"
            aria-expanded={editing}
            aria-controls={panelId}
            onClick={() => setEditing(!editing)}
            disabled={busy}
            className="ms-auto inline-flex min-h-11 min-w-28 shrink-0 justify-center max-[380px]:w-full items-center gap-2 rounded-full border border-transparent bg-[#10473e] px-3 text-xs font-medium sm:text-sm text-white hover:bg-[#193e36] aria-expanded:border-gilt/50 aria-expanded:bg-paper aria-expanded:text-ink dark:bg-action dark:text-on-action"
          >
            {editing ? (
              <>
                إغلاق <span aria-hidden="true">×</span>
              </>
            ) : (
              <>
                <EditIcon />
                تعديل الملف
              </>
            )}
          </button>
        )}
      </div>
      {editable && (
        <div
          hidden={!editing}
          id={panelId}
          className="mt-4 divide-y divide-line rounded-2xl border border-line bg-paper p-1"
        >
          <Link href="/settings?edit=profile#settings-profile" className={row}>
            <EditIcon />
            البيانات والصورة الشخصية
          </Link>
          <button
            type="button"
            className={row}
            disabled={busy}
            onClick={() => fileInput.current?.click()}
          >
            <svg
              aria-hidden="true"
              className="size-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <circle cx="8" cy="8" r="1.5" />
              <path d="M4 18L9 13L12 16L17 10L21 14" />
            </svg>
            {busy ? 'لحظة…' : coverUrl ? 'غيّر الغلاف' : 'أضف غلافًا'}
          </button>
          <input
            hidden
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(event) => void onPick(event.target.files?.[0])}
          />
          {coverUrl && (
            <button
              type="button"
              className={row + ' text-danger'}
              disabled={busy}
              onClick={() => void onRemove()}
            >
              <svg
                aria-hidden="true"
                className="size-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M3 6H21M9 6V3H15V6M5 6L6 21H18L19 6M10 10V17M14 10V17" />
              </svg>
              أزل الغلاف
            </button>
          )}
          {error && (
            <p role="alert" className="p-3 text-sm text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </>
  );
}
