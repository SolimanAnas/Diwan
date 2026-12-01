import type { Metadata } from 'next';
import Link from 'next/link';
import { PostCard } from '@/components/post-card';
import { Verse } from '@/components/verse';
import { getSaved } from '@/lib/posts';
import { requireProfile } from '@/lib/viewer';

export const metadata: Metadata = { title: 'المحفوظات', robots: { index: false } };

export default async function SavedPage() {
  const viewer = await requireProfile('/saved');
  const saved = await getSaved(viewer.user.id);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-verse text-3xl font-bold">المحفوظات</h1>
      <p className="mt-2 text-ink-soft">ما حفظته من المجلس والمكتبة. لا يراها غيرك.</p>

      {saved.length === 0 ? (
        <p className="mt-10 text-center text-ink-soft">
          لم تحفظ شيئًا بعد. احفظ بيتًا من{' '}
          <Link href="/library" className="text-ink underline underline-offset-4">
            المكتبة
          </Link>{' '}
          أو منشورًا من{' '}
          <Link href="/feed" className="text-ink underline underline-offset-4">
            المجلس
          </Link>
          .
        </p>
      ) : (
        <div className="mt-6 divide-y divide-line">
          {saved.map((entry) =>
            entry.type === 'post' ? (
              <PostCard key={`p-${entry.post.id}`} post={entry.post} signedIn />
            ) : (
              <div key={`v-${entry.verse.id}`} className="py-6">
                <Link href={`/verses/${entry.verse.id}`} className="block rounded-lg">
                  <Verse
                    sadr={entry.verse.sadr}
                    ajuz={entry.verse.ajuz}
                    className="verse-compact"
                  />
                </Link>
                <p className="mt-2 text-sm text-ink-soft">
                  من المكتبة:{' '}
                  {[
                    entry.verse.poetName,
                    entry.verse.poemTitle ? `«${entry.verse.poemTitle}»` : null,
                  ]
                    .filter(Boolean)
                    .join('، ')}
                </p>
              </div>
            ),
          )}
        </div>
      )}
    </div>
  );
}
