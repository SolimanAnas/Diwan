import type { ReactNode } from 'react';

/** The custom radio dot: a themed ring that fills on selection (no browser-blue radio). */
export const radioDotClass =
  'mt-0.5 size-5 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-ink-soft/50 bg-surface ' +
  'checked:border-ink checked:bg-[radial-gradient(circle,var(--color-ink)_0_38%,transparent_42%)] ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

/**
 * One option card shared by every radio group of the duel form: the dot is pinned to
 * the title row, the selected card gets the same border weight and tint.
 */
export function RadioCard({
  title,
  children,
  ...input
}: {
  title: ReactNode;
  children?: ReactNode;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'title'>) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-(--radius-control) border-[1.5px] border-line bg-surface p-3 transition-colors has-[:checked]:border-ink has-[:checked]:bg-selected">
      <input type="radio" {...input} className={radioDotClass} />
      <span className="min-w-0">
        <span className="flex items-center gap-2 text-base font-semibold leading-snug text-ink">
          {title}
        </span>
        {children ? (
          <span className="mt-0.5 block text-sm leading-snug text-ink-soft">{children}</span>
        ) : null}
      </span>
    </label>
  );
}
