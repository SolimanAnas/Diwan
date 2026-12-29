'use client';

import Link from 'next/link';
import { useReader } from '@/lib/use-reader';
import { ReportDialog } from './report-dialog';

interface ReportButtonProps {
  target: { type: 'verse' | 'poem'; id: string };
  /** Where to come back to after signing in. */
  returnTo: string;
}

/**
 * «بلّغ عن خطأ»: opens the report form, or asks the reader to sign in first. Decided in the
 * browser: the saved page is the same for everyone, so it holds the signed-out link.
 */
export function ReportButton({ target, returnTo }: ReportButtonProps) {
  const { userId } = useReader();
  const triggerClass =
    'inline-flex min-h-11 items-center rounded-md text-sm text-ink underline decoration-line underline-offset-4 hover:decoration-ink';

  if (!userId) {
    return (
      <Link href={`/sign-in?next=${encodeURIComponent(returnTo)}`} className={triggerClass}>
        بلّغ عن خطأ (يتطلب الدخول)
      </Link>
    );
  }
  return <ReportDialog target={target} triggerClassName={triggerClass} />;
}
