'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { shrinkImage } from '@/lib/shrink-image';
import { GroupCover, GroupMark } from './group-mark';

const SHAPES = {
  cover: { width: 1500, ratio: 3, maxBytes: 600_000 },
  icon: { width: 384, ratio: 1, maxBytes: 200_000 },
} as const;

const LABELS = {
  cover: { title: 'الغلاف', hint: 'صورة عريضة أعلى صفحة المجموعة.', add: 'أضف غلافًا' },
  icon: { title: 'الشعار', hint: 'صورة مربعة تظهر بجانب اسمها.', add: 'أضف شعارًا' },
} as const;

/**
 * The founder's picker for a group's cover or icon: a live preview, then change or remove.
 * The browser crops and shrinks the picture before it is sent.
 */
export function GroupImageEditor({
  groupId,
  groupName,
  kind,
  initialUrl,
}: {
  groupId: string;
  groupName: string;
  kind: 'cover' | 'icon';
  initialUrl: string | null;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = LABELS[kind];
  const endpoint = `/api/group-images/${groupId}/${kind}`;

  async function onPick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const body = new FormData();
      body.set('image', await shrinkImage(file, SHAPES[kind]), `${kind}.jpg`);
      const response = await fetch(endpoint, { method: 'POST', body });
      const result = (await response.json().catch(() => null)) as {
        ok?: boolean;
        url?: string;
        message?: string;
      } | null;
      if (!response.ok || !result?.ok || !result.url) {
        setError(result?.message ?? 'تعذّر حفظ الصورة.');
        return;
      }
      setUrl(result.url);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error && err.message === 'too-large'
          ? 'حجم الصورة كبير جدًا بعد الضغط.'
          : 'تعذّرت قراءة الصورة. اختر صورة JPG أو PNG أو WebP.',
      );
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  async function onRemove() {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(endpoint, { method: 'DELETE' });
      if (!response.ok) {
        setError('تعذّرت إزالة الصورة.');
        return;
      }
      setUrl(null);
      router.refresh();
    } catch {
      setError('تعذّرت إزالة الصورة.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="rounded-3xl border border-line/80 bg-surface p-4"
      data-testid={`group-${kind}-editor`}
    >
      <div className="flex items-center gap-4">
        {kind === 'cover' ? (
          <div className="min-w-0 flex-1 overflow-hidden rounded-2xl">
            <GroupCover name={groupName} imageUrl={url} className="aspect-[3/1] h-auto" />
          </div>
        ) : (
          <GroupMark name={groupName} imageUrl={url} size="lg" />
        )}
        {kind === 'icon' ? (
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{label.title}</p>
            <p className="text-sm text-ink-soft">{label.hint}</p>
          </div>
        ) : null}
      </div>
      {kind === 'cover' ? (
        <div className="mt-3">
          <p className="font-semibold">{label.title}</p>
          <p className="text-sm text-ink-soft">{label.hint}</p>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="inline-flex min-h-10 items-center rounded-full border border-line bg-paper px-4 text-sm font-medium hover:border-ink-soft disabled:opacity-60"
        >
          {busy ? 'لحظة…' : url ? 'غيّر الصورة' : label.add}
        </button>
        {url ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onRemove()}
            className="inline-flex min-h-10 items-center rounded-full px-4 text-sm font-medium text-danger hover:bg-danger/10 disabled:opacity-60"
          >
            أزل الصورة
          </button>
        ) : null}
        <input
          ref={input}
          hidden
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label={label.add}
          disabled={busy}
          onChange={(event) => void onPick(event.target.files?.[0])}
        />
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
