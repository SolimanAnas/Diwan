import Link from 'next/link';
import { getViewer } from '@/lib/viewer';
import { ReportDialog } from './report-dialog';

interface ReportButtonProps {
  target: { type: 'verse' | 'poem'; id: string };
  /** Where to come back to after signing in. */
  returnTo: string;
}

/** «بلّغ عن خطأ»: opens the report form, or asks the reader to sign in first. */
export async function ReportButton({ target, returnTo }: ReportButtonProps) {
  const viewer = await getViewer();
  const triggerClass =
    'inline-flex min-h-11 items-center rounded-md text-sm text-ink underline decoration-line underline-offset-4 hover:decoration-ink';

  if (!viewer) {
    return (
      <Link href={`/sign-in?next=${encodeURIComponent(returnTo)}`} className={triggerClass}>
        بلّغ عن خطأ (يتطلب الدخول)
      </Link>
    );
  }
  return <ReportDialog target={target} triggerClassName={triggerClass} />;
}
