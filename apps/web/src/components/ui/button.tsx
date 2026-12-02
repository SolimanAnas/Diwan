import Link from 'next/link';
import type { ComponentProps } from 'react';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger';

const base =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-(--radius-control) px-5 text-base font-medium ' +
  'transition-all duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] motion-safe:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55 select-none';

const variants: Record<Variant, string> = {
  primary:
    'bg-action text-on-action shadow-xs hover:-translate-y-0.5 hover:bg-action/90 hover:shadow-md active:translate-y-0 active:bg-action/85',
  secondary:
    'border border-line bg-surface/85 text-ink backdrop-blur-sm hover:-translate-y-0.5 hover:border-ink-soft hover:shadow-sm active:translate-y-0 active:bg-paper',
  quiet: 'text-ink underline-offset-4 hover:underline px-2',
  danger:
    'border border-danger/40 bg-surface/85 text-danger hover:border-danger hover:shadow-sm active:bg-paper',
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
