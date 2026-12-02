'use client';

import { useEffect, useState } from 'react';
import { withBase } from '@/lib/paths';

export interface ShareableVerse {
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

async function renderVerseCardPng(verse: ShareableVerse): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const size = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const isDark =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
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
    try {
      await navigator.clipboard.writeText(url ? `${text}\n\n${url}` : text);
      flashStatus('تم نسخ نص البيت.');
    } catch {
      flashStatus('تعذّر نسخ النص.');
    }
  }

  async function handleCopyTextOnly() {
    try {
      await navigator.clipboard.writeText(formatVerseText(verse));
      flashStatus('تم نسخ نص البيت.');
    } catch {
      flashStatus('تعذّر نسخ النص.');
    }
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
    try {
      await navigator.clipboard.writeText(url);
      flashStatus('تم نسخ الرابط.');
    } catch {
      flashStatus('تعذّر نسخ الرابط.');
    }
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
          <button
            type="button"
            onClick={handleShareText}
            className="flex min-h-12 w-full cursor-pointer items-center justify-between rounded-(--radius-control) bg-action px-4 text-sm font-medium text-on-action transition-all duration-150 hover:bg-action/90 active:scale-[0.98]"
          >
            <span>مشاركة النص</span>
            <span className="text-xs opacity-80">نص منسّق</span>
          </button>

          <button
            type="button"
            onClick={handleShareImage}
            disabled={busy}
            className="flex min-h-12 w-full cursor-pointer items-center justify-between rounded-(--radius-control) border border-line bg-surface px-4 text-sm font-medium text-ink transition-all duration-150 hover:border-rubric/60 active:scale-[0.98] disabled:opacity-55"
          >
            <span>{busy ? 'جارٍ تجهيز الصورة…' : 'مشاركة كصورة'}</span>
            <span className="text-xs text-ink-soft">بطاقة PNG</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCopyTextOnly}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-(--radius-control) border border-line bg-paper/75 px-3 text-sm text-ink transition-colors hover:border-ink-soft"
            >
              نسخ النص
            </button>
            {verse.sharePath ? (
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex min-h-11 cursor-pointer items-center justify-center rounded-(--radius-control) border border-line bg-paper/75 px-3 text-sm text-ink transition-colors hover:border-ink-soft"
              >
                نسخ الرابط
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
