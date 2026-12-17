import type { Metadata } from 'next';
import Link from 'next/link';
import { requireProfile } from '@/lib/viewer';
import { NewGroupForm } from './new-group-form';

export const metadata: Metadata = { robots: { index: false }, title: 'مجموعة جديدة' };

export default async function NewGroupPage() {
  await requireProfile('/groups/new');
  return (
    <div className="majlis-theme">
      <div className="mx-auto w-full max-w-xl px-3 py-1.5 sm:px-4 sm:py-3">
        <nav aria-label="مسار الصفحة" className="mb-2 text-sm text-ink-soft">
          <Link href="/feed" className="hover:text-ink hover:underline">
            المجلس
          </Link>
          <span aria-hidden="true" className="mx-1.5">
            ‹
          </span>
          <Link href="/groups" className="hover:text-ink hover:underline">
            المجموعات
          </Link>
        </nav>
        <div className="rounded-(--radius-sheet) border border-line/80 bg-surface/60 p-4 sm:p-6">
          <h1 className="font-verse text-2xl font-bold">مجموعة جديدة</h1>
          <p className="mt-1 text-sm text-ink-soft">
            حلقة لمن يجمعهم ذوق واحد: لشاعر، أو عصر، أو غرض من أغراض الشعر.
          </p>
          <div className="mt-5">
            <NewGroupForm />
          </div>
        </div>
      </div>
    </div>
  );
}
