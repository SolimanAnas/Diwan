import { randomUUID } from 'node:crypto';
import { createDatabase, schema, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything } from '@workspace/db/seed';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type * as PostActions from '@/app/actions/posts';
import type * as SocialActions from '@/app/actions/social';
import type * as Posts from './posts';

/*
 * Reposts and quote posts against a real Postgres, in its own database (the test database
 * name + "_reposts"): who may repost, where reposts show up, and what a quote embeds.
 */
const baseUrl = process.env.TEST_DATABASE_URL;
const viewer = vi.hoisted(() => ({ current: null as null | { user: { id: string } } }));
vi.mock('./viewer', () => ({
  getViewer: async () =>
    viewer.current && { ...viewer.current, profile: { handle: 'x', displayName: 'x' } },
}));
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));

describe.skipIf(!baseUrl)('reposts and quotes (integration)', () => {
  let handle: DatabaseHandle;
  let posts: typeof Posts;
  let social: typeof SocialActions;
  let postActions: typeof PostActions;

  async function user(name: string) {
    const id = randomUUID();
    await handle.db.insert(schema.users).values({ id, name, email: `${id}@example.test` });
    await handle.db
      .insert(schema.profiles)
      .values({ userId: id, handle: `u${id.slice(0, 8)}`, displayName: name });
    return id;
  }

  async function thought(authorId: string, body: string, createdAt = new Date()) {
    const [row] = await handle.db
      .insert(schema.posts)
      .values({ authorId, kind: 'thought', attribution: 'original', body, createdAt })
      .returning({ id: schema.posts.id });
    return row!.id;
  }

  const follow = (followerId: string, followeeId: string) =>
    handle.db.insert(schema.follows).values({ followerId, followeeId });

  const repostAt = (userId: string, postId: string, createdAt: Date) =>
    handle.db.insert(schema.reposts).values({ userId, postId, createdAt });

  const as = (id: string) => {
    viewer.current = { user: { id } };
  };

  const ids = (page: Posts.PostPage) => page.posts.map((post) => post.id);

  const notificationsOf = async (recipientId: string, kind: 'repost' | 'quote') =>
    handle.db
      .select({ actorId: schema.notifications.actorId, postId: schema.notifications.postId })
      .from(schema.notifications)
      .where(
        and(eq(schema.notifications.recipientId, recipientId), eq(schema.notifications.kind, kind)),
      );

  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000);

  beforeAll(async () => {
    const parsed = new URL(baseUrl!);
    const name = `${parsed.pathname.slice(1)}_reposts`;
    parsed.pathname = `/${name}`;
    const admin = createDatabase(baseUrl!, { max: 1 });
    const exists = await admin.db.execute(sql`SELECT 1 FROM pg_database WHERE datname = ${name}`);
    if (exists.length === 0) await admin.db.execute(sql.raw(`CREATE DATABASE "${name}"`));
    await admin.close();
    const reset = createDatabase(parsed.toString(), { max: 1 });
    await dropEverything(reset.db);
    await reset.close();
    await runMigrations(parsed.toString());
    handle = createDatabase(parsed.toString(), { max: 2 });

    Object.assign(process.env, {
      DATABASE_URL: parsed.toString(),
      APP_URL: 'http://localhost:3999',
      BETTER_AUTH_SECRET: 'integration-test-secret-integration-test-secret',
      SPEECH_PROVIDER: 'mock',
    });
    posts = await import('./posts');
    social = await import('@/app/actions/social');
    postActions = await import('@/app/actions/posts');
  }, 90_000);

  afterAll(async () => {
    viewer.current = null;
    await handle?.close();
  });

  it('reposts and takes a repost back, telling the author once', async () => {
    const author = await user('الكاتب');
    const fan = await user('المعجب');
    const post = await thought(author, 'خاطرة تستحق النشر');

    as(fan);
    expect(await social.toggleRepost(post)).toEqual({ reposted: true, count: 1 });
    expect(await notificationsOf(author, 'repost')).toEqual([{ actorId: fan, postId: post }]);
    expect((await posts.getPost(post, fan))?.viewer.reposted).toBe(true);
    expect((await posts.getPost(post, author))?.repostCount).toBe(1);

    expect(await social.toggleRepost(post)).toEqual({ reposted: false, count: 0 });
    // Reposting again refreshes the unread notification instead of adding one.
    await social.toggleRepost(post);
    expect(await notificationsOf(author, 'repost')).toHaveLength(1);
  });

  it('refuses one’s own post, a reply, a hidden post and a blocked author', async () => {
    const author = await user('صاحب');
    const other = await user('آخر');
    const blocker = await user('حاظر');
    const own = await thought(author, 'منشوري');
    const [reply] = await handle.db
      .insert(schema.posts)
      .values({
        authorId: other,
        kind: 'thought',
        attribution: 'original',
        body: 'رد',
        replyToId: own,
        threadRootId: own,
      })
      .returning({ id: schema.posts.id });
    const hidden = await thought(other, 'مخفي');
    await handle.db
      .update(schema.posts)
      .set({ moderationState: 'hidden' })
      .where(eq(schema.posts.id, hidden));
    const blockers = await thought(blocker, 'لا تعده');
    await handle.db.insert(schema.blocks).values({ blockerId: blocker, blockedId: author });

    as(author);
    expect(await social.toggleRepost(own)).toBeNull();
    expect(await social.toggleRepost(reply!.id)).toBeNull();
    expect(await social.toggleRepost(hidden)).toBeNull();
    expect(await social.toggleRepost(blockers)).toBeNull();
    const [{ value }] = (await handle.db.execute(
      sql`SELECT count(*)::int AS value FROM reposts WHERE user_id = ${author}`,
    )) as unknown as [{ value: number }];
    expect(value).toBe(0);
  });

  it('puts followees’ reposts in the following feed, once, at the time of the repost', async () => {
    const reader = await user('القارئ');
    const friend = await user('الصديق');
    const second = await user('صديق ثان');
    const stranger = await user('غريب');
    await follow(reader, friend);
    await follow(reader, second);

    const old = await thought(stranger, 'قديم أعيد نشره', minutesAgo(600));
    const fresh = await thought(friend, 'جديد من الصديق', minutesAgo(30));
    await repostAt(second, old, minutesAgo(50));
    await repostAt(friend, old, minutesAgo(10));

    const feed = await posts.getFollowingFeed(reader, null);
    expect(ids(feed).filter((id) => id === old)).toHaveLength(1);
    // The latest repost (10 minutes ago) places it above the friend's post (30 minutes ago).
    expect(ids(feed).indexOf(old)).toBeLessThan(ids(feed).indexOf(fresh));
    const shown = feed.posts.find((post) => post.id === old)!;
    expect(shown.repostedBy?.displayName).toBe('الصديق');
    expect(feed.posts.find((post) => post.id === fresh)!.repostedBy).toBeNull();

    // Discover stays newest-first by writing time, with no repost label.
    const discover = await posts.getDiscoverFeed(reader, null);
    expect(discover.posts.find((post) => post.id === old)?.repostedBy ?? null).toBeNull();
  });

  it('leaves out reposts by a muted followee and posts by a muted author', async () => {
    const reader = await user('قارئ');
    const loud = await user('صاخب');
    const quiet = await user('هادئ');
    const mutedAuthor = await user('مكتوم');
    await follow(reader, loud);
    await follow(reader, quiet);
    const byStranger = await thought(await user('بعيد'), 'منشور بعيد');
    const byMuted = await thought(mutedAuthor, 'منشور المكتوم');
    await repostAt(loud, byStranger, new Date());
    await repostAt(quiet, byMuted, new Date());
    await handle.db.insert(schema.mutes).values([
      { muterId: reader, mutedId: loud },
      { muterId: reader, mutedId: mutedAuthor },
    ]);

    const feed = ids(await posts.getFollowingFeed(reader, null));
    expect(feed).not.toContain(byStranger);
    expect(feed).not.toContain(byMuted);
  });

  it('shows a reader’s reposts on their profile, under «all» only', async () => {
    const reposter = await user('المعيد');
    const original = await thought(await user('الأصل'), 'نص أصلي');
    const own = await thought(reposter, 'نصي', minutesAgo(60));
    await repostAt(reposter, original, minutesAgo(5));

    const all = await posts.getProfilePosts(reposter, null, null, 'all');
    expect(ids(all)).toEqual([original, own]);
    expect(all.posts[0]!.repostedBy?.displayName).toBe('المعيد');
    expect(ids(await posts.getProfilePosts(reposter, null, null, 'original'))).not.toContain(
      original,
    );
  });

  it('pages through a feed of reposts without repeats or gaps', async () => {
    const reader = await user('متصفح');
    const busy = await user('نشيط');
    await follow(reader, busy);
    const expected: string[] = [];
    for (let i = 0; i < 25; i += 1) {
      const post = await thought(await user(`كاتب ${i}`), `منشور ${i}`, minutesAgo(1000 + i));
      // Reposted in the reverse order of writing, so activity and writing order differ.
      await repostAt(busy, post, minutesAgo(25 - i));
      expected.unshift(post);
    }

    const first = await posts.getFollowingFeed(reader, null);
    expect(first.nextCursor).not.toBeNull();
    const { decodeCursor } = await import('./feed-cursor');
    const second = await posts.getFollowingFeed(reader, decodeCursor(first.nextCursor));
    expect([...ids(first), ...ids(second)]).toEqual(expected);
    expect(second.nextCursor).toBeNull();
  });

  it('pages the feeds ordered by writing time too', async () => {
    const prolific = await user('غزير');
    for (let i = 0; i < 22; i += 1) await thought(prolific, `نص ${i}`, minutesAgo(i));
    const { decodeCursor } = await import('./feed-cursor');
    const first = await posts.getProfilePosts(prolific, null, null, 'recitations');
    expect(first.posts).toHaveLength(0);
    const discover = await posts.getDiscoverFeed(null, null);
    expect(discover.nextCursor).not.toBeNull();
    const next = await posts.getDiscoverFeed(null, decodeCursor(discover.nextCursor));
    expect(next.posts.length).toBeGreaterThan(0);
    for (const id of ids(next)) expect(ids(discover)).not.toContain(id);
  });

  it('publishes a quote that embeds the post and tells its author', async () => {
    const poet = await user('الشاعر');
    const critic = await user('الناقد');
    const quoted = await thought(poet, 'بيت يستوقف');

    as(critic);
    const form = new FormData();
    form.set('kind', 'thought');
    form.set('body', 'ما أجمل هذا');
    form.set('quotedPostId', quoted);
    const result = await postActions.publishPost({ status: 'idle' }, form);
    expect(result.status).toBe('published');

    const view = await posts.getPost(result.postId!, null);
    expect(view?.quote?.postId).toBe(quoted);
    expect(view?.quote?.post?.body).toBe('بيت يستوقف');
    expect(await notificationsOf(poet, 'quote')).toEqual([
      { actorId: critic, postId: result.postId },
    ]);

    // Once the quoted post is deleted, the quote stays but its embed says it is gone.
    await handle.db
      .update(schema.posts)
      .set({ deletedAt: new Date() })
      .where(eq(schema.posts.id, quoted));
    const after = await posts.getPost(result.postId!, null);
    expect(after?.quote).toEqual({ postId: quoted, post: null });
  });

  it('keeps a picture’s description for screen readers, trimmed and editable', async () => {
    const author = await user('المصوّر');
    const [image] = await handle.db
      .insert(schema.postImages)
      .values({
        ownerId: author,
        mimeType: 'image/jpeg',
        width: 10,
        height: 10,
        data: Buffer.from([0xff, 0xd8]),
      })
      .returning({ id: schema.postImages.id });

    as(author);
    const form = new FormData();
    form.set('kind', 'thought');
    form.set('body', 'صورة من المكتبة');
    form.set('imageId', image!.id);
    form.set('imageAlt', '  رفّ   كتب قديمة  ');
    const result = await postActions.publishPost({ status: 'idle' }, form);
    expect(result.status).toBe('published');
    expect((await posts.getPost(result.postId!, null))?.image?.alt).toBe('رفّ كتب قديمة');

    const edit = new FormData();
    edit.set('body', 'صورة من المكتبة');
    edit.set('imageAlt', '');
    await postActions.editPost(result.postId!, edit);
    expect((await posts.getPost(result.postId!, null))?.image?.alt).toBeNull();
  });

  it('refuses to quote a post whose author blocked the reader', async () => {
    const blocker = await user('الحاجب');
    const reader = await user('المحجوب');
    const post = await thought(blocker, 'لا يقتبس');
    await handle.db.insert(schema.blocks).values({ blockerId: blocker, blockedId: reader });

    as(reader);
    const form = new FormData();
    form.set('kind', 'thought');
    form.set('body', 'محاولة');
    form.set('quotedPostId', post);
    const result = await postActions.publishPost({ status: 'idle' }, form);
    expect(result.status).toBe('error');
    expect(await notificationsOf(blocker, 'quote')).toEqual([]);
  });
});
