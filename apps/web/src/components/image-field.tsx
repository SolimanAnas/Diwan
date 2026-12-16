'use client';

import { useId, useRef, useState } from 'react';
import { IMAGE_ALT_MAX } from '@workspace/db/rules';
import { POST_IMAGES_PER_POST } from '@/lib/post-rules';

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

interface Item {
  key: string;
  /** Server id: an uploaded picture, or one the post already has. */
  id: string;
  preview: string;
  /** What the picture shows, for readers who cannot see it. */
  alt: string;
}

/** Upload one picture; resolves to its id, or throws a message for the reader. */
async function upload(file: File): Promise<{ id: string; preview: string }> {
  let shrunk: Awaited<ReturnType<typeof shrink>>;
  try {
    shrunk = await shrink(file);
  } catch {
    throw new Error('تعذّرت قراءة هذه الصورة. جرّب صورة أخرى.');
  }
  const body = new FormData();
  body.set('image', shrunk.blob, 'image.jpg');
  body.set('width', String(shrunk.width));
  body.set('height', String(shrunk.height));
  const response = await fetch('/api/post-images', { method: 'POST', body });
  const result = (await response.json().catch(() => null)) as {
    ok?: boolean;
    imageId?: string;
    message?: string;
  } | null;
  if (!response.ok || !result?.ok || !result.imageId) {
    throw new Error(result?.message ?? 'تعذّر رفع الصورة.');
  }
  return { id: result.imageId, preview: URL.createObjectURL(shrunk.blob) };
}

/**
 * Attach up to four pictures to a post. Each file is shrunk here and uploaded
 * as soon as it is chosen; the form carries one `imageId` per picture, in
 * order, with its description as `imageAlt:<id>`. `existing` lists pictures the
 * post already has (editing): the form also says `imagesChanged=1` once the
 * reader adds, removes or describes one.
 */
export function ImageField({
  existing = [],
  onPicked,
}: {
  existing?: { id: string; url: string; alt?: string | null }[];
  /** Called once a picture is attached. */
  onPicked?: () => void;
}) {
  const inputId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>(() =>
    existing.map((image) => ({
      key: image.id,
      id: image.id,
      preview: image.url,
      alt: image.alt ?? '',
    })),
  );
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const room = POST_IMAGES_PER_POST - items.length - busy;

  async function onPick(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const chosen = [...files].slice(0, Math.max(0, room));
    if (files.length > chosen.length) {
      setError(`يمكن إرفاق ${POST_IMAGES_PER_POST} صور على الأكثر.`);
    }
    if (fileInput.current) fileInput.current.value = '';
    setBusy((count) => count + chosen.length);
    await Promise.all(
      chosen.map(async (file) => {
        try {
          const { id, preview } = await upload(file);
          setItems((current) => [...current, { key: id, id, preview, alt: '' }]);
          setChanged(true);
          onPicked?.();
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : 'تعذّر رفع الصورة.');
        } finally {
          setBusy((count) => count - 1);
        }
      }),
    );
  }

  function onDescribe(key: string, alt: string) {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, alt } : item)));
    setChanged(true);
  }

  function onRemove(key: string) {
    setItems((current) => current.filter((item) => item.key !== key));
    setChanged(true);
  }

  const many = items.length > 1;
  return (
    <div className="space-y-2">
      {items.map((item) => (
        <input key={item.key} type="hidden" name="imageId" value={item.id} />
      ))}
      <input type="hidden" name="imagesChanged" value={changed ? '1' : ''} />
      {items.length ? (
        <ul
          className={`grid gap-2 ${many ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1'}`}
          aria-label="الصور المرفقة"
        >
          {items.map((item, index) => (
            <li key={item.key} className={`space-y-1.5 ${many ? '' : 'w-fit max-w-full'}`}>
              <div
                className={`relative overflow-hidden rounded-(--radius-sheet) border border-line bg-paper ${
                  many ? 'aspect-square' : ''
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- a local preview or our own picture route */}
                <img
                  src={item.preview}
                  alt={many ? `الصورة المرفقة ${index + 1}` : 'الصورة المرفقة'}
                  className={many ? 'size-full object-cover' : 'max-h-64 w-auto max-w-full'}
                />
                <button
                  type="button"
                  onClick={() => onRemove(item.key)}
                  aria-label={many ? `أزل الصورة ${index + 1}` : 'أزل الصورة'}
                  className="absolute end-1.5 top-1.5 grid size-8 place-items-center rounded-full bg-ink/70 text-paper hover:bg-ink"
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
              <input
                type="text"
                name={`imageAlt:${item.id}`}
                value={item.alt}
                onChange={(event) => onDescribe(item.key, event.target.value)}
                maxLength={IMAGE_ALT_MAX}
                dir="auto"
                placeholder="صِف الصورة (اختياري)"
                aria-label={many ? `وصف الصورة ${index + 1}` : 'وصف الصورة'}
                className={`block min-h-9 w-full max-w-full rounded-lg border border-line bg-surface px-2.5 text-sm placeholder:text-ink-soft/80 focus-visible:outline-2 focus-visible:outline-focus ${
                  many ? '' : 'min-w-60'
                }`}
              />
            </li>
          ))}
        </ul>
      ) : null}
      {room > 0 || busy > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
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
            {busy > 0 ? 'جارٍ رفع الصورة…' : items.length ? 'أضف صورة أخرى' : 'أضف صورة'}
            <input
              id={inputId}
              ref={fileInput}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              disabled={busy > 0}
              onChange={(event) => void onPick(event.target.files)}
            />
          </label>
          <span className="text-xs text-ink-soft">حتى {POST_IMAGES_PER_POST} صور</span>
        </div>
      ) : null}
      <p role="status" className="text-sm text-danger">
        {error}
      </p>
    </div>
  );
}
