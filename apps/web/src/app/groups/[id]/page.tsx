import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PostCard } from '@/components/post-card';
import { JoinGroupButton } from '@/components/join-group-button';
import { buttonClass } from '@/components/ui/button';
import { decodeCursor } from '@/lib/feed-cursor';
import { getGroup } from '@/lib/groups';
import { getGroupPosts } from '@/lib/posts';
import { getViewer } from '@/lib/viewer';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export async function generateMetadata({ params }: PageProps<'/groups/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const group = UUID_RE.test(id) ? await getGroup(id, null) : null;
  return { title: group?.name ?? 'مجموعة' };
}

export default async function GroupPage({ params, searchParams }: PageProps<'/groups/[id]'>) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const query = await searchParams;
  const viewer = await getViewer();
  const viewerId = viewer?.user.id ?? null;
  const group = await getGroup(id, viewerId);
  if (!group) notFound();
  const cursor = decodeCursor(typeof query.cursor === 'string' ? query.cursor : null);
  const feed = await getGroupPosts(id, viewerId, cursor);
  const member = group.role !== null;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-3 pb-28 sm:py-8">
      <Link href="/groups" className="text-sm text-ink-soft underline underline-offset-4">
        كل المجموعات
      </Link>
      <h1 className="mt-2 font-verse text-3xl font-bold">{group.name}</h1>
      {group.description ? <p className="mt-2 whitespace-pre-line">{group.description}</p> : null}
      <p className="mt-2 text-sm text-ink-soft" data-testid="group-members">
        {group.memberCount} عضوًا
      </p>
      <div className="mt-4 flex flex-wrap items-start gap-3">
        {viewer?.profile ? (
          group.role === 'owner' ? (
            <span className="text-sm text-ink-soft">أنت مؤسّس هذه المجموعة.</span>
          ) : (
            <JoinGroupButton groupId={group.id} initiallyMember={member} />
          )
        ) : (
          <Link
            href={`/sign-in?next=${encodeURIComponent(`/groups/${group.id}`)}`}
            className={buttonClass('primary')}
          >
            سجّل الدخول لتنضم
          </Link>
        )}
        {member ? (
          <Link href={`/compose?group=${group.id}`} className={buttonClass('secondary')}>
            انشر في المجموعة
          </Link>
        ) : null}
      </div>

      <section className="mt-8" aria-label="منشورات المجموعة">
        {feed.posts.length === 0 ? (
          <p className="text-ink-soft">لا منشورات بعد{member ? '؛ ابدأ أنت.' : '.'}</p>
        ) : (
          <div className="divide-y divide-line">
            {feed.posts.map((post) => (
              <PostCard
                canModerate={viewer?.user.role === 'admin'}
                key={post.id}
                post={post}
                signedIn={Boolean(viewer?.profile)}
              />
            ))}
          </div>
        )}
        {feed.nextCursor ? (
          <div className="mt-6 flex justify-center">
            <Link
              href={`/groups/${group.id}?${new URLSearchParams({ cursor: feed.nextCursor }).toString()}`}
              className={buttonClass('secondary')}
            >
              منشورات أقدم
            </Link>
          </div>
        ) : null}
      </section>
    </div>
  );
}
