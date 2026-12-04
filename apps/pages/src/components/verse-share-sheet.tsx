'use client';

import { useEffect, useState } from 'react';
import { copyToClipboard } from '@/lib/clipboard';
import { toggle, updateState, useLocalState } from '@/lib/client/store';
import { withBase } from '@/lib/paths';
import { UiIcon } from './ui-icon';

export interface ShareableVerse {
  verseId?: string;
  sadr: string;
  ajuz: string | null;
  poetName?: string | null;
  poemTitle?: string | null;
  sharePath?: string | null;
}

function formatVerseText(verse: ShareableVerse): string {
  const lines = [verse.sadr];
  if (verse.ajuz) lines.push(verse.ajuz);
  const meta = [verse.poetName, verse.poemTitle ? `«${verse.poemTitle}»` : null]
    .filter(Boolean)
    .join(' — ');
  if (meta) lines.push('', `— ${meta}`);
  return lines.join('\n');
}

function wrapArabicLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Layout of /brand/share-frame.webp (1254 px square), measured on the artwork. */
const FRAME = {
  size: 1254,
  centerX: 627,
  /** The frame's own gilt divider; the sadr sits above it, the ajuz below. */
  dividerY: 524,
  sadrZone: [232, 500],
  ajuzZone: [552, 800],
  textWidth: 780,
  /** Navy name plate, and the small plate beneath it for the poem title. */
  plate: { y: 1024, width: 300 },
  titlePlate: { y: 1111, width: 340 },
} as const;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${src}`));
    image.src = src;
  });
}

/** Shrink the font until the text fits, then cut it with an ellipsis if it still does not. */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: (px: number) => string,
  from: number,
  to: number,
): string {
  for (let px = from; px >= to; px -= 2) {
    ctx.font = font(px);
    if (ctx.measureText(text).width <= maxWidth) return text;
  }
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Lines centred vertically in a zone, shrinking the font for long hemistichs. */
function drawHemistich(
  ctx: CanvasRenderingContext2D,
  text: string,
  zone: readonly [number, number],
) {
  const [top, bottom] = zone;
  let px = 60;
  let lines: string[] = [];
  for (; px >= 40; px -= 4) {
    ctx.font = `700 ${px}px Amiri, "Noto Naskh Arabic", serif`;
    lines = wrapArabicLines(ctx, text, FRAME.textWidth);
    if (lines.length * px * 1.75 <= bottom - top) break;
  }
  const lineHeight = px * 1.75;
  let y = (top + bottom) / 2 - ((lines.length - 1) * lineHeight) / 2;
  for (const line of lines) {
    ctx.fillText(line, FRAME.centerX, y);
    y += lineHeight;
  }
}

async function drawFramedCard(
  ctx: CanvasRenderingContext2D,
  verse: ShareableVerse,
  frameSrc: string,
) {
  const frame = await loadImage(frameSrc);
  // The frame has rounded, transparent corners; sit it on the app's ink navy.
  ctx.fillStyle = '#17203A';
  ctx.fillRect(0, 0, FRAME.size, FRAME.size);
  ctx.drawImage(frame, 0, 0, FRAME.size, FRAME.size);

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#17203A';
  if (verse.ajuz) {
    drawHemistich(ctx, verse.sadr, FRAME.sadrZone);
    drawHemistich(ctx, verse.ajuz, FRAME.ajuzZone);
  } else {
    drawHemistich(ctx, verse.sadr, [FRAME.sadrZone[0], FRAME.ajuzZone[1]]);
  }

  const amiri = (px: number) => `700 ${px}px Amiri, "Noto Naskh Arabic", serif`;
  const plex = (px: number) => `500 ${px}px "IBM Plex Sans Arabic", system-ui, sans-serif`;
  ctx.fillStyle = '#F3E3B5';
  const poet = fitText(ctx, verse.poetName || 'مجهول القائل', FRAME.plate.width, amiri, 40, 26);
  ctx.fillText(poet, FRAME.centerX, FRAME.plate.y + 2);
  if (verse.poemTitle) {
    ctx.fillStyle = '#6B5418';
    const title = fitText(ctx, `«${verse.poemTitle}»`, FRAME.titlePlate.width, plex, 26, 18);
    ctx.fillText(title, FRAME.centerX, FRAME.titlePlate.y);
  }
}

/** The plain card, drawn when the frame artwork cannot be loaded (e.g. offline). */
function drawPlainCard(ctx: CanvasRenderingContext2D, verse: ShareableVerse, size: number) {
  const isDark = document.documentElement.dataset.theme === 'dark';
  const palette = isDark
    ? {
        bg: '#0E1322',
        card: '#161C30',
        ink: '#ECE8DE',
        inkSoft: '#A3A9BC',
        rubric: '#EE8A78',
        gilt: '#D9BC6E',
        line: '#2A3250',
      }
    : {
        bg: '#F3F4F8',
        card: '#FFFFFF',
        ink: '#17203A',
        inkSoft: '#565E77',
        rubric: '#A3352B',
        gilt: '#836720',
        line: '#D9DDE7',
      };

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, size, size);

  const glow = ctx.createRadialGradient(size / 2, size * 0.25, 40, size / 2, size * 0.35, 620);
  glow.addColorStop(0, isDark ? 'rgba(217,188,110,0.10)' : 'rgba(131,103,32,0.08)');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  const pad = 76;
  const cardW = size - pad * 2;
  const cardH = size - pad * 2;
  ctx.fillStyle = palette.card;
  ctx.beginPath();
  ctx.roundRect(pad, pad, cardW, cardH, 36);
  ctx.fill();

  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.strokeStyle = isDark ? 'rgba(217,188,110,0.28)' : 'rgba(131,103,32,0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(pad + 18, pad + 18, cardW - 36, cardH - 36, 26);
  ctx.stroke();

  ctx.save();
  ctx.translate(size / 2, pad + 88);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = palette.rubric;
  ctx.fillRect(-7, -7, 14, 14);
  ctx.restore();

  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(size / 2 - 90, pad + 88);
  ctx.lineTo(size / 2 - 24, pad + 88);
  ctx.moveTo(size / 2 + 24, pad + 88);
  ctx.lineTo(size / 2 + 90, pad + 88);
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.ink;
  ctx.font = '700 54px Amiri, "Noto Naskh Arabic", serif';

  const maxTextWidth = cardW - 140;
  const sadrLines = wrapArabicLines(ctx, verse.sadr, maxTextWidth);
  const ajuzLines = verse.ajuz ? wrapArabicLines(ctx, verse.ajuz, maxTextWidth) : [];
  const lineHeight = 96;
  const totalLines = sadrLines.length + ajuzLines.length;
  const gapBetweenHemistichs = ajuzLines.length > 0 ? 34 : 0;
  const blockHeight = totalLines * lineHeight + gapBetweenHemistichs;
  let y = size / 2 - blockHeight / 2 + lineHeight / 2 - 24;

  for (const line of sadrLines) {
    ctx.fillText(line, size / 2, y);
    y += lineHeight;
  }

  if (ajuzLines.length > 0) {
    ctx.save();
    ctx.translate(size / 2, y - lineHeight / 2 + gapBetweenHemistichs / 2);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = palette.rubric;
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();

    y += gapBetweenHemistichs;
    for (const line of ajuzLines) {
      ctx.fillText(line, size / 2, y);
      y += lineHeight;
    }
  }

  const footerY = size - pad - 118;
  if (verse.poetName) {
    ctx.fillStyle = palette.gilt;
    ctx.font = '700 32px Amiri, "Noto Naskh Arabic", serif';
    ctx.fillText(verse.poetName, size / 2, footerY);
  }
  if (verse.poemTitle) {
    ctx.fillStyle = palette.inkSoft;
    ctx.font = '400 24px "IBM Plex Sans Arabic", system-ui, sans-serif';
    ctx.fillText(`«${verse.poemTitle}»`, size / 2, footerY + 42);
  }
}

async function renderVerseCardPng(verse: ShareableVerse): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  try {
    canvas.width = canvas.height = FRAME.size;
    await drawFramedCard(ctx, verse, withBase('/brand/share-frame.webp'));
  } catch {
    canvas.width = canvas.height = 1080;
    drawPlainCard(ctx, verse, 1080);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Failed to export PNG'))),
      'image/png',
    );
  });
}

export function VerseShareSheet({
  open,
  onOpenChange,
  verse,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  verse: ShareableVerse;
}) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { mine } = useLocalState();
  const saved = verse.verseId ? mine.verses.includes(verse.verseId) : false;

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onOpenChange(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;

  function flashStatus(msg: string) {
    setStatus(msg);
    setTimeout(() => setStatus(null), 3500);
  }

  function fullShareUrl(): string | undefined {
    if (!verse.sharePath) return undefined;
    return new URL(withBase(verse.sharePath), window.location.origin).toString();
  }

  async function handleShareText() {
    const text = formatVerseText(verse);
    const url = fullShareUrl();
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: verse.poetName ?? 'بيت من الشعر',
          text,
          ...(url ? { url } : {}),
        });
        onOpenChange(false);
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;
      }
    }
    const copied = await copyToClipboard(url ? `${text}\n\n${url}` : text);
    flashStatus(copied ? 'تم نسخ نص البيت.' : 'تعذّر نسخ النص.');
  }

  async function handleCopyTextOnly() {
    const copied = await copyToClipboard(formatVerseText(verse));
    flashStatus(copied ? 'تم نسخ نص البيت.' : 'تعذّر نسخ النص.');
  }

  async function handleShareImage() {
    setBusy(true);
    try {
      const blob = await renderVerseCardPng(verse);
      const file = new File([blob], 'diwan-verse.png', { type: 'image/png' });

      if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: verse.poetName ?? 'بيت من الشعر',
            text: formatVerseText(verse),
          });
          onOpenChange(false);
          return;
        } catch (err) {
          if ((err as DOMException)?.name === 'AbortError') return;
        }
      }

      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = 'diwan-verse.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
      flashStatus('تم تنزيل صورة البيت.');
    } catch {
      flashStatus('تعذّر إنشاء الصورة.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyLink() {
    const url = fullShareUrl();
    if (!url) return;
    const copied = await copyToClipboard(url);
    flashStatus(copied ? 'تم نسخ الرابط.' : 'تعذّر نسخ الرابط.');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 backdrop-blur-xs sm:items-center"
      onClick={() => onOpenChange(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pages-share-title"
        dir="rtl"
        className="manuscript-frame w-full max-w-md p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="pages-share-title" className="font-verse text-2xl font-bold text-ink">
            مشاركة البيت
          </h2>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="إغلاق"
            className="grid size-9 cursor-pointer place-items-center rounded-full border border-line bg-paper/80 text-ink-soft transition-colors hover:border-ink-soft hover:text-ink"
          >
            ×
          </button>
        </div>

        <div className="mt-4 rounded-(--radius-control) border border-line/70 bg-paper/75 p-4 text-center">
          <p className="font-verse text-lg leading-relaxed text-ink">{verse.sadr}</p>
          {verse.ajuz ? (
            <p className="mt-1 font-verse text-lg leading-relaxed text-ink">{verse.ajuz}</p>
          ) : null}
          {verse.poetName ? <p className="mt-2 text-xs text-ink-soft">{verse.poetName}</p> : null}
        </div>

        <div className="mt-5 grid gap-2.5">
          {verse.verseId ? (
            <button
              type="button"
              onClick={() => {
                if (!verse.verseId) return;
                const willSave = !saved;
                updateState((s) => ({
                  ...s,
                  mine: { ...s.mine, verses: toggle(s.mine.verses, verse.verseId!) },
                }));
                flashStatus(willSave ? 'حُفظ البيت في مكتبتي.' : 'أُزيل البيت من مكتبتي.');
              }}
              data-testid="verse-menu-save"
              className="flex min-h-12 w-full cursor-pointer items-center justify-between rounded-(--radius-control) border border-gilt/50 bg-gilt/10 px-4 text-sm font-medium text-ink transition-all duration-150 hover:border-gilt active:scale-[0.98]"
            >
              <span className="inline-flex items-center gap-2">
                <UiIcon name={saved ? 'bookmark-star' : 'bookmark'} size="sm" />
                <span>{saved ? 'إزالة من مكتبتي' : 'حفظ في مكتبتي'}</span>
              </span>
              <span className="text-xs text-ink-soft">{saved ? 'في مكتبتي' : 'مكتبتي'}</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={handleShareText}
            className="flex min-h-12 w-full cursor-pointer items-center justify-between rounded-(--radius-control) bg-action px-4 text-sm font-medium text-on-action transition-all duration-150 hover:bg-action/90 active:scale-[0.98]"
          >
            <span className="inline-flex items-center gap-2">
              <UiIcon name="share" size="sm" />
              <span>مشاركة النص</span>
            </span>
            <span className="text-xs opacity-80">نص منسّق</span>
          </button>

          <button
            type="button"
            onClick={handleShareImage}
            disabled={busy}
            className="flex min-h-12 w-full cursor-pointer items-center justify-between rounded-(--radius-control) border border-line bg-surface px-4 text-sm font-medium text-ink transition-all duration-150 hover:border-rubric/60 active:scale-[0.98] disabled:opacity-55"
          >
            <span className="inline-flex items-center gap-2">
              <UiIcon name="image" size="sm" />
              <span>{busy ? 'جارٍ تجهيز الصورة…' : 'مشاركة كصورة'}</span>
            </span>
            <span className="text-xs text-ink-soft">بطاقة PNG</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCopyTextOnly}
              className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-(--radius-control) border border-line bg-paper/75 px-3 text-sm text-ink transition-colors hover:border-ink-soft"
            >
              <UiIcon name="copy" size="xs" />
              <span>نسخ النص</span>
            </button>
            {verse.sharePath ? (
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-(--radius-control) border border-line bg-paper/75 px-3 text-sm text-ink transition-colors hover:border-ink-soft"
              >
                <UiIcon name="external" size="xs" />
                <span>نسخ الرابط</span>
              </button>
            ) : null}
          </div>
        </div>

        {status ? (
          <p role="status" className="mt-3 text-center text-sm text-rubric">
            {status}
          </p>
        ) : null}
      </div>
    </div>
  );
}
