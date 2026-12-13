import type { Metadata } from 'next';
import Link from 'next/link';
import { requireProfile } from '@/lib/viewer';
import { PollComposer } from './poll-composer';

export const metadata: Metadata = { robots: { index: false }, title: 'استطلاع جديد' };

export default async function ComposePollPage() {
  await requireProfile('/compose/poll');
  return (
    <div className="mx-auto w-full max-w-xl px-4 pt-3 pb-28 sm:py-8">
      <h1 className="text-center font-verse text-2xl font-bold">استطلاع للمجلس</h1>
      <p className="mt-0.5 text-center text-sm text-ink-soft">
        اطرح سؤالًا ودع أهل المجلس يصوّتون.{' '}
        <Link href="/compose" className="underline underline-offset-4">
          نشر عادي
        </Link>
      </p>
      <div className="mt-4">
        <PollComposer />
      </div>
    </div>
  );
}
