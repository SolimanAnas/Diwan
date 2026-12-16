'use client';

import { Dialog } from 'radix-ui';
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { PostImageView } from '@/lib/posts';

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arabicNumber = (n: number) => String(n).replace(/\d/gu, (d) => ARABIC_DIGITS[Number(d)]!);

/** The author's description when they wrote one, otherwise where the picture sits. */
function altFor(image: PostImageView, index: number, total: number) {
  if (image.alt) return image.alt;
  return total > 1
    ? `صورة مرفقة بالمنشور ${arabicNumber(index + 1)} من ${arabicNumber(total)}`
    : 'صورة مرفقة بالمنشور';
}

function Chevron({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`size-6 fill-none stroke-current ${flip ? '-scale-x-100' : ''}`}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

/**
 * A post's pictures: a tidy grid in the card and, on a tap, a full-screen
 * viewer with swipe, arrow keys and a counter. Reading order is right to left,
 * so «التالية» moves left and the arrows follow the page direction.
 */
export function PostGallery({ images }: { images: PostImageView[] }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const swipeFrom = useRef<number | null>(null);
  const total = images.length;

  const go = useCallback(
    (step: number) => setIndex((current) => (current + step + total) % total),
    [total],
  );

  if (!total) return null;
  const current = images[index] ?? images[0]!;

  function show(at: number) {
    setIndex(at);
    setOpen(true);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (total < 2) return;
    // Right to left: the left arrow goes forward, the right arrow back.
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      go(1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      go(-1);
    }
  }

  function onPointerDown(event: PointerEvent) {
    swipeFrom.current = event.clientX;
  }

  function onPointerUp(event: PointerEvent) {
    const from = swipeFrom.current;
    swipeFrom.current = null;
    if (from === null || total < 2) return;
    const dx = event.clientX - from;
    if (Math.abs(dx) < 48) return;
    // Swiping right reveals the next picture in a right-to-left strip.
    go(dx > 0 ? 1 : -1);
  }

  return (
    <>
      {total === 1 ? (
        <button
          type="button"
          onClick={() => show(0)}
          className="mx-auto block w-fit max-w-full cursor-zoom-in rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          aria-label="اعرض الصورة كاملة"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- our own picture route, already shrunk */}
          <img
            src={images[0]!.url}
            alt={altFor(images[0]!, 0, 1)}
            width={images[0]!.width}
            height={images[0]!.height}
            loading="lazy"
            decoding="async"
            className="max-h-[32rem] w-auto max-w-full rounded-2xl border border-line/70 bg-paper object-contain"
          />
        </button>
      ) : (
        <div
          className={`grid aspect-[16/10] gap-1 overflow-hidden rounded-2xl border border-line/70 bg-paper ${
            total === 2 ? 'grid-cols-2' : 'grid-cols-2 grid-rows-2'
          }`}
          data-testid="post-gallery"
        >
          {images.map((image, at) => (
            <button
              key={image.id}
              type="button"
              onClick={() => show(at)}
              className={`relative min-h-0 cursor-zoom-in overflow-hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${
                // Three pictures: the first stands tall beside the other two.
                total === 3 && at === 0 ? 'row-span-2' : ''
              }`}
              aria-label={`اعرض الصورة ${arabicNumber(at + 1)} من ${arabicNumber(total)}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- our own picture route, already shrunk */}
              <img
                src={image.url}
                alt={altFor(image, at, total)}
                width={image.width}
                height={image.height}
                loading="lazy"
                decoding="async"
                className="size-full object-cover transition-transform duration-300 hover:scale-[1.02]"
              />
            </button>
          ))}
        </div>
      )}

      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          {/* Clicks here must not reach the card around the gallery (it folds on a tap). */}
          <Dialog.Overlay
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm"
            onClick={(event) => event.stopPropagation()}
          />
          <Dialog.Content
            className="fixed inset-0 z-50 flex flex-col text-white outline-none"
            onKeyDown={onKeyDown}
            onClick={(event) => event.stopPropagation()}
            aria-describedby={undefined}
          >
            <Dialog.Title className="sr-only">صور المنشور</Dialog.Title>
            <div className="flex items-center justify-between gap-3 px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2">
              <p className="text-sm text-white/80" aria-live="polite">
                {total > 1 ? `${arabicNumber(index + 1)} من ${arabicNumber(total)}` : null}
              </p>
              <Dialog.Close
                className="grid size-11 place-items-center rounded-full bg-white/10 transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
                aria-label="أغلق"
              >
                <svg
                  viewBox="0 0 16 16"
                  aria-hidden="true"
                  className="size-4 fill-none stroke-current"
                >
                  <path d="M3 3l10 10M13 3L3 13" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </Dialog.Close>
            </div>
            <div
              className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center px-2 pb-[max(env(safe-area-inset-bottom),1rem)] select-none"
              onPointerDown={onPointerDown}
              onPointerUp={onPointerUp}
              onClick={(event) => {
                if (event.target === event.currentTarget) setOpen(false);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- our own picture route, already shrunk */}
              <img
                key={current.id}
                src={current.url}
                alt={altFor(current, index, total)}
                width={current.width}
                height={current.height}
                className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
                draggable={false}
              />
              {total > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() => go(-1)}
                    aria-label="الصورة السابقة"
                    className="absolute start-3 top-1/2 hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white sm:grid"
                  >
                    <Chevron />
                  </button>
                  <button
                    type="button"
                    onClick={() => go(1)}
                    aria-label="الصورة التالية"
                    className="absolute end-3 top-1/2 hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white sm:grid"
                  >
                    <Chevron flip />
                  </button>
                </>
              ) : null}
            </div>
            {total > 1 ? (
              <div className="flex justify-center gap-1.5 pb-[max(env(safe-area-inset-bottom),1rem)]">
                {images.map((image, at) => (
                  <button
                    key={image.id}
                    type="button"
                    onClick={() => setIndex(at)}
                    aria-label={`الصورة ${arabicNumber(at + 1)}`}
                    aria-current={at === index ? 'true' : undefined}
                    className={`h-1.5 rounded-full transition-all ${at === index ? 'w-6 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/70'}`}
                  />
                ))}
              </div>
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
