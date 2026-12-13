import type { Metadata } from 'next';
import { requireProfile } from '@/lib/viewer';
import { NewGroupForm } from './new-group-form';

export const metadata: Metadata = { robots: { index: false }, title: 'مجموعة جديدة' };

export default async function NewGroupPage() {
  await requireProfile('/groups/new');
  return (
    <div className="mx-auto w-full max-w-xl px-4 pt-3 pb-28 sm:py-8">
      <h1 className="text-center font-verse text-2xl font-bold">مجموعة جديدة</h1>
      <p className="mt-0.5 text-center text-sm text-ink-soft">
        حلقة مفتوحة لمن يجمعهم ذوق واحد. يقرأها الجميع وينشر فيها أعضاؤها.
      </p>
      <div className="mt-4">
        <NewGroupForm />
      </div>
    </div>
  );
}
