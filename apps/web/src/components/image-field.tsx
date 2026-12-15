'use client';

import { IMAGE_ALT_MAX } from '@workspace/db/rules';
import { useId, useRef, useState } from 'react';

const MAX_SIDE = 1600;
const MAX_BYTES = 600_000;

/** Shrink a chosen picture in the browser: a JPEG no larger than 1600 px and about 600 KB. */
async function shrink(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  let scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    for (const quality of [0.86, 0.72, 0.58]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', quality),
      );
      if (blob && blob.size <= MAX_BYTES) {
        bitmap.close();
        return { blob, width, height };
      }
    }
    scale *= 0.75;
  }
  bitmap.close();
  throw new Error('too-large');
}

/**
 * Attach one picture to a post. The file is shrunk here, uploaded as soon as
 * it is chosen, and its id goes with the form (`imageId`). `existingUrl` shows
 * a picture the post already has (editing); removing it sets `removeImage`.
 */
export function ImageField({
  existingUrl,
  existingAlt,
  onPicked,
}: {
  existingUrl?: string | null;
  /** The description the attached picture already has (editing). */
  existingAlt?: string | null;
  /** Called once a picture is attached. */
  onPicked?: () => void;
}) {
  const inputId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [imageId, setImageId] = useState('');
  const [preview, setPreview] = useState<string | null>(existingUrl ?? null);
  const [removed, setRemoved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onPick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const { blob, width, height } = await shrink(file);
      const body = new FormData();
      body.set('image', blob, 'image.jpg');
      body.set('width', String(width));
      body.set('height', String(height));
      const response = await fetch('/api/post-images', { method: 'POST', body });
      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        imageId?: string;
        message?: string;
      } | null;
      if (!response.ok || !result?.ok || !result.imageId) {
        setError(result?.message ?? 'تعذّر رفع الصورة.');
        return;
      }
      setImageId(result.imageId);
      setRemoved(false);
      setPreview(URL.createObjectURL(blob));
      onPicked?.();
    } catch {
      setError('تعذّرت قراءة هذه الصورة. جرّب صورة أخرى.');
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  function onRemove() {
    setImageId('');
    setPreview(null);
    setRemoved(Boolean(existingUrl));
  }

  return (
    <div className="space-y-2">
      <input type="hidden" name="imageId" value={imageId} />
      <input type="hidden" name="removeImage" value={removed ? '1' : ''} />
      {preview ? (
        <div className="relative w-fit max-w-full overflow-hidden rounded-(--radius-sheet) border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local preview or our own picture route */}
          <img src={preview} alt="الصورة المرفقة" className="max-h-64 w-auto max-w-full" />
          <button
            type="button"
            onClick={onRemove}
            aria-label="أزل الصورة"
            className="absolute end-2 top-2 grid size-8 place-items-center rounded-full bg-ink/70 text-paper hover:bg-ink"
          >
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              className="size-3.5 fill-none stroke-current"
            >
              <path d="M3 3l10 10M13 3L3 13" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      ) : null}
      {preview ? (
        <div className="max-w-md">
          <label htmlFor={`${inputId}-alt`} className="block text-sm text-ink-soft">
            صف الصورة لمن لا يراها (اختياري)
          </label>
          <input
            id={`${inputId}-alt`}
            name="imageAlt"
            type="text"
            maxLength={IMAGE_ALT_MAX}
            defaultValue={existingAlt ?? ''}
            placeholder="مثلًا: مخطوطة قديمة لبيت من المعلقات"
            className="mt-1 block min-h-10 w-full rounded-lg border border-line bg-surface px-3 text-base text-ink placeholder:text-ink-soft/70"
          />
        </div>
      ) : null}
      <div>
        <label
          htmlFor={inputId}
          className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm text-ink-soft hover:border-ink-soft hover:text-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-5 fill-none stroke-current"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="5" width="18" height="14" rx="2.5" />
            <circle cx="9" cy="10.5" r="1.5" />
            <path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5" />
          </svg>
          {busy ? 'جارٍ رفع الصورة…' : preview ? 'غيّر الصورة' : 'أضف صورة'}
          <input
            id={inputId}
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            disabled={busy}
            onChange={(event) => void onPick(event.target.files?.[0])}
          />
        </label>
      </div>
      <p role="status" className="text-sm text-danger">
        {error}
      </p>
    </div>
  );
}
