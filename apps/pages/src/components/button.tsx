import Link from 'next/link';
import type { ComponentProps } from 'react';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger';

const base =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-(--radius-control) px-5 text-base font-medium ' +
  'transition-all duration-150 motion-safe:active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55 select-none';

const variants: Record<Variant, string> = {
  primary: 'bg-action text-on-action hover:bg-action/90 active:bg-action/80',
  secondary: 'border border-line bg-surface text-ink hover:border-ink-soft active:bg-paper',
  quiet: 'text-ink underline-offset-4 hover:underline px-2',
  danger: 'border border-danger/40 bg-surface text-danger hover:border-danger active:bg-paper',
};

export function buttonClass(variant: Variant = 'primary', extra?: string): string {
  return [base, variants[variant], extra].filter(Boolean).join(' ');
}

export function Button({
  variant = 'primary',
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'> & { variant?: Variant }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}

export function ButtonLink({
  variant = 'primary',
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={buttonClass(variant, className)} {...props} />;
}
