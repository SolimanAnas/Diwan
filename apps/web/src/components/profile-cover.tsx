'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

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

const pill =
  'inline-flex min-h-8 cursor-pointer items-center rounded-full bg-ink/65 px-3 text-xs font-medium text-paper backdrop-blur-sm transition-colors hover:bg-ink/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60';

/**
 * The band at the top of a profile: the reader's own wide picture, or a quiet
 * ornament when there is none. The owner can set, replace or remove it here.
 */
export function ProfileCover({
  displayName,
  initialCoverUrl,
  editable = false,
}: {
  displayName: string;
  initialCoverUrl: string | null;
  editable?: boolean;
}) {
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
    <div className="relative -mx-4 -mt-4 mb-3 overflow-hidden rounded-t-(--radius-sheet) sm:-mx-6 sm:-mt-6 sm:mb-4">
      {coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- our own picture route, already shrunk
        <img
          src={coverUrl}
          alt={`غلاف ملف ${displayName}`}
          width={1500}
          height={500}
          className="aspect-[3/1] max-h-56 w-full bg-paper object-cover"
          data-testid="profile-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className="h-16 bg-[radial-gradient(circle_at_20%_120%,color-mix(in_srgb,var(--color-gilt)_30%,transparent),transparent_55%),linear-gradient(120deg,color-mix(in_srgb,var(--color-rubric)_14%,transparent),color-mix(in_srgb,var(--color-gilt)_18%,transparent))] sm:h-20"
        />
      )}
      {editable ? (
        <div className="absolute end-2 bottom-2 flex gap-1.5">
          <label className={pill} aria-disabled={busy}>
            {busy ? 'لحظة…' : coverUrl ? 'غيّر الغلاف' : 'أضف غلافًا'}
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={busy}
              onChange={(event) => void onPick(event.target.files?.[0])}
            />
          </label>
          {coverUrl ? (
            <button type="button" className={pill} disabled={busy} onClick={() => void onRemove()}>
              أزل الغلاف
            </button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="absolute start-2 bottom-2 rounded-full bg-paper/90 px-3 py-1 text-xs text-rubric"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
