import type { Metadata } from 'next';
import { PostCard } from '@/components/post-card';
import { getSaved } from '@/lib/posts';
import { getViewer } from '@/lib/viewer';
import { MyLibraryClient } from './my-library-client';

export const metadata: Metadata = { title: 'محفوظاتي', robots: { index: false } };

export default async function SavedPage({ searchParams }: PageProps<'/saved'>) {
  const initialTab = (await searchParams).tab === 'duel' ? 'duel' : 'all';
  const viewer = await getViewer();
  const saved = viewer?.profile ? await getSaved(viewer.user.id) : [];
  const savedPosts = saved.filter(
    (entry): entry is Extract<(typeof saved)[number], { type: 'post' }> => entry.type === 'post',
  );

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-verse text-3xl font-bold">محفوظاتي</h1>
      <p className="mt-2 text-ink-soft">
        أبياتك وقصائدك وشعراؤك المفضّلون، خاصة بك وحدك لا يراها غيرك.{' '}
        {viewer?.profile
          ? 'مُزامَنة مع حسابك.'
          : 'محفوظة محليًا على جهازك وتُزامَن تلقائيًا عند تسجيل الدخول.'}
      </p>

      <MyLibraryClient key={initialTab} hasPosts={savedPosts.length > 0} initialTab={initialTab} />

      {savedPosts.length > 0 ? (
        <section aria-labelledby="my-posts-heading" className="mt-10">
          <h2 id="my-posts-heading" className="font-verse text-2xl font-bold">
            منشورات المجلس المحفوظة
          </h2>
          <div className="mt-3 divide-y divide-line border-y border-line">
            {savedPosts.map((entry) => (
              <PostCard
                canModerate={viewer?.user.role === 'admin'}
                key={`p-${entry.post.id}`}
                post={entry.post}
                signedIn
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
