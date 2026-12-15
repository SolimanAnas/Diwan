'use client';

import { Button } from './ui/button';
import { Verse } from './verse';

export function LibraryTextOffer({
  verse,
  selected,
  disabled,
  onChoose,
}: {
  verse: { sadr: string; ajuz: string | null; poetName: string | null; poemTitle: string | null };
  selected?: boolean;
  disabled?: boolean;
  onChoose: () => void;
}) {
  return (
    <section
      dir="rtl"
      aria-label="النص المقترح من المكتبة"
      className="space-y-2 rounded-(--radius-control) border border-gilt/35 bg-surface p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
        <p className="font-semibold">النصّ في المكتبة</p>
        <p className="text-ink-soft">
          {[verse.poetName, verse.poemTitle].filter(Boolean).join(' · ')}
        </p>
      </div>
      <Verse sadr={verse.sadr} ajuz={verse.ajuz} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button
          type="button"
          variant={selected ? 'secondary' : 'primary'}
          className="min-h-11"
          disabled={disabled}
          aria-pressed={selected}
          onClick={onChoose}
        >
          {selected ? 'ألغِ اعتماد النصّ' : 'اعتمد نصّ المكتبة'}
        </Button>
        <p role="status" className="text-sm text-ink-soft">
          {selected
            ? 'اعتُمد نصّ المكتبة. نقطتان عند الإرسال.'
            : 'إن كان هذا بيتك، اعتمد النصّ قبل الإرسال.'}
        </p>
      </div>
    </section>
  );
}
