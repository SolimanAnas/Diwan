'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Composer } from '@/components/composer';
import { LibraryGate } from '@/components/use-library';
import { FullAppNote } from '@/components/full-app-note';
import { useLocalState } from '@/lib/client/store';

export function ComposeForm() {
  const router = useRouter();
  const { profile } = useLocalState();
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4 sm:px-6 sm:pb-14 sm:pt-14">
      <h1 className="font-verse text-3xl font-bold">انشر في المجلس</h1>
      <FullAppNote what="المنشورات" className="mt-4" />
      <div className="mt-8">
        {profile ? (
          <LibraryGate>
            {(library) => (
              <Composer library={library} onDone={(id) => router.push(`/posts/?id=${id}`)} />
            )}
          </LibraryGate>
        ) : (
          <p className="manuscript-frame p-6 text-center">
            <Link href="/sign-in/" className="font-medium underline underline-offset-4">
              ادخل المجلس
            </Link>{' '}
            لتنشر.
          </p>
        )}
      </div>
    </div>
  );
}
