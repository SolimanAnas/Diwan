'use client';

import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import { refreshViewer } from '@/lib/use-viewer';

const AVATAR_SIDE = 320;
const AVATAR_MAX_BYTES = 300_000;

/** Center-crop to a square and shrink in the browser (JPEG <= 300 KB). */
async function shrinkAvatar(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const srcSide = Math.min(bitmap.width, bitmap.height);
  const sx = Math.floor((bitmap.width - srcSide) / 2);
  const sy = Math.floor((bitmap.height - srcSide) / 2);

  let side = Math.min(AVATAR_SIDE, srcSide);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, side, side);
    context.drawImage(bitmap, sx, sy, srcSide, srcSide, 0, 0, side, side);
    for (const quality of [0.88, 0.74, 0.6]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', quality),
      );
      if (blob && blob.size <= AVATAR_MAX_BYTES) {
        bitmap.close();
        return blob;
      }
    }
    side = Math.max(128, Math.round(side * 0.75));
  }
  bitmap.close();
  throw new Error('too-large');
}

export function ProfileAvatar({
  displayName,
  avatarUrl,
  sizeClass = 'size-24 text-4xl',
  className = '',
}: {
  displayName: string;
  avatarUrl: string | null;
  sizeClass?: string;
  className?: string;
}) {
  const initial = [...displayName.trim()][0] ?? '؟';
  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- served from /api/avatars/[userId] with immutable cache-busting
      <img
        src={avatarUrl}
        alt={`صورة ${displayName}`}
        className={`${sizeClass} shrink-0 rounded-full border border-line/80 bg-surface object-cover ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`grid ${sizeClass} shrink-0 place-items-center rounded-full bg-action font-verse leading-none text-on-action ${className}`}
    >
      {initial}
    </span>
  );
}

/**
 * Interactive profile picture picker used on `/u/[handle]` (owner view) and `/settings`.
 * Compresses to a 320×320 JPEG in the browser and uploads to `/api/profile-avatar`.
 */
export function ProfileAvatarPicker({
  displayName,
  initialAvatarUrl,
  compact = false,
}: {
  displayName: string;
  initialAvatarUrl: string | null;
  /** Compact overlay mode for the profile hero card; full row mode for settings. */
  compact?: boolean;
}) {
  const router = useRouter();
  const inputId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onPick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const blob = await shrinkAvatar(file);
      const body = new FormData();
      body.set('image', blob, 'avatar.jpg');
      const response = await fetch('/api/profile-avatar', { method: 'POST', body });
      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        avatarUrl?: string;
        message?: string;
      } | null;
      if (!response.ok || !result?.ok || !result.avatarUrl) {
        setError(result?.message ?? 'تعذّر حفظ الصورة.');
        return;
      }
      setAvatarUrl(result.avatarUrl);
      refreshViewer();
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
      const response = await fetch('/api/profile-avatar', { method: 'DELETE' });
      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
      } | null;
      if (!response.ok || !result?.ok) {
        setError(result?.message ?? 'تعذّر إزالة الصورة.');
        return;
      }
      setAvatarUrl(null);
      refreshViewer();
      router.refresh();
    } catch {
      setError('تعذّر إزالة الصورة.');
    } finally {
      setBusy(false);
    }
  }

  const inputEl = (
    <input
      ref={fileInput}
      id={inputId}
      type="file"
      accept="image/jpeg,image/png,image/webp"
      disabled={busy}
      onChange={(event) => void onPick(event.target.files?.[0])}
      className="sr-only"
    />
  );

  if (compact) {
    return (
      <div className="inline-flex flex-col items-start gap-1.5">
        {inputEl}
        <div className="relative inline-block">
          <ProfileAvatar
            displayName={displayName}
            avatarUrl={avatarUrl}
            sizeClass="size-22 sm:size-24 text-4xl"
            className="ring-4 ring-paper shadow-sm"
          />
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={busy}
            aria-label={avatarUrl ? 'تغيير صورة الملف' : 'إضافة صورة للملف'}
            title={avatarUrl ? 'تغيير الصورة' : 'إضافة صورة'}
            className="absolute -bottom-1 -left-1 grid size-9 place-items-center rounded-full border border-line bg-paper text-ink shadow-sm transition-colors hover:bg-surface disabled:opacity-60"
          >
            {busy ? (
              <span
                aria-hidden="true"
                className="size-4 animate-spin rounded-full border-2 border-ink/30 border-t-ink"
              />
            ) : (
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="size-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
            )}
          </button>
        </div>
        {avatarUrl ? (
          <button
            type="button"
            onClick={() => void onRemove()}
            disabled={busy}
            className="text-xs text-ink-soft underline decoration-line underline-offset-4 hover:text-ink disabled:opacity-60"
          >
            إزالة الصورة
          </button>
        ) : (
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={busy}
            className="text-xs font-medium text-rubric underline decoration-rubric/40 underline-offset-4 hover:text-ink disabled:opacity-60"
          >
            أضف صورة
          </button>
        )}
        {error ? (
          <p role="alert" className="max-w-[16rem] text-xs text-rubric">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {inputEl}
      <div className="flex flex-wrap items-center gap-4">
        <ProfileAvatar
          displayName={displayName}
          avatarUrl={avatarUrl}
          sizeClass="size-16 text-2xl"
        />
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={busy}
            className="inline-flex min-h-10 items-center rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink-soft disabled:opacity-60"
          >
            {busy ? 'جارٍ الرفع…' : avatarUrl ? 'تغيير الصورة' : 'اختر صورة'}
          </button>
          {avatarUrl ? (
            <button
              type="button"
              onClick={() => void onRemove()}
              disabled={busy}
              className="inline-flex min-h-10 items-center px-2 text-sm text-ink-soft underline decoration-line underline-offset-4 hover:text-ink disabled:opacity-60"
            >
              إزالة
            </button>
          ) : null}
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-rubric">
          {error}
        </p>
      ) : null}
    </div>
  );
}
