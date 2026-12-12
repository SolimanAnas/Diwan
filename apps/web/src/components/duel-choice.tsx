import type { ReactNode } from 'react';
import { DuelIcon, type DuelIconName } from './duel-icon';
import { radioDotClass } from './radio-card';

/**
 * A big radio card for the duel form: the icon from the sprite sheet on top, its name
 * under it, one line of explanation. The native radio stays (visually hidden) so the
 * form, keyboard and screen readers work as before; the selected card gets a gilt frame.
 */
export function DuelChoice({
  icon,
  title,
  children,
  ...input
}: {
  icon: DuelIconName;
  title: ReactNode;
  children?: ReactNode;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'title'>) {
  return (
    <label className="duel-choice group relative flex min-w-0 cursor-pointer flex-col items-center gap-1 wrap-anywhere rounded-(--radius-sheet) border-[1.5px] border-line bg-surface px-2 pt-2 pb-2 text-center transition-[transform,border-color,box-shadow,background-color] duration-200 has-[:checked]:border-gilt has-[:checked]:bg-selected has-[:checked]:shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-gilt)_35%,transparent)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus active:scale-[0.98]">
      <input type="radio" {...input} className="sr-only" />
      <DuelIcon
        name={icon}
        className="size-12 transition-transform duration-200 group-has-[:checked]:scale-110 sm:size-16"
      />
      <span className="font-brand text-base leading-tight font-bold text-ink">{title}</span>
      {children ? (
        <span className="block text-[0.7rem] leading-snug text-ink-soft">{children}</span>
      ) : null}
      <span
        aria-hidden="true"
        className="absolute end-2 top-2 hidden size-5 place-items-center rounded-full bg-gilt text-paper group-has-[:checked]:grid"
      >
        <svg
          viewBox="0 0 16 16"
          className="size-3"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3.5 8.5l3 3 6-6.5" />
        </svg>
      </span>
    </label>
  );
}

export { radioDotClass };
