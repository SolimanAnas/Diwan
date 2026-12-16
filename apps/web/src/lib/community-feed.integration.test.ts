import { randomUUID } from 'node:crypto';
import { createDatabase, schema, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything } from '@workspace/db/seed';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Community from './community';
import type * as Posts from './posts';

/*
 * The مجلس feed helpers against a real Postgres, in its own database (the test
 * database name + "_community"): pictures in order, the «new posts» count, and
 * the sidebar's suggested readers and active groups.
 */
const baseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!baseUrl)('community feed (integration)', () => {
  let handle: DatabaseHandle;
  let posts: typeof Posts;
  let community: typeof Community;

  async function user(name: string) {
    const id = randomUUID();
    await handle.db.insert(schema.users).values({ id, name, email: `${id}@example.test` });
    await handle.db
      .insert(schema.profiles)
      .values({ userId: id, handle: `u${id.slice(0, 8)}`, displayName: name });
    return id;
  }

  async function thought(authorId: string, body: string, extra: { groupId?: string } = {}) {
    const [row] = await handle.db
      .insert(schema.posts)
      .values({ authorId, kind: 'thought', attribution: 'original', body, ...extra })
      .returning({
        id: schema.posts.id,
        createdAt: sql<string>`to_char(${schema.posts.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
      });
    return row!;
  }

  beforeAll(async () => {
    const parsed = new URL(baseUrl!);
    const name = `${parsed.pathname.slice(1)}_community`;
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
    community = await import('./community');
  }, 90_000);

  afterAll(async () => {
    await handle?.close();
  });

  it('returns every picture of a post in its order', async () => {
    const author = await user('المصوّر');
    const post = await thought(author, 'خاطرة بصور');
    const picture = (position: number, width: number) => ({
      ownerId: author,
      postId: post.id,
      mimeType: 'image/png',
      width,
      height: 10,
      position,
      data: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    });
    await handle.db
      .insert(schema.postImages)
      .values([picture(2, 30), picture(0, 10), picture(1, 20)]);

    const view = await posts.getPost(post.id, null);
    expect(view?.images.map((image) => image.width)).toEqual([10, 20, 30]);
    expect(view?.images[0]?.url).toMatch(/^\/api\/post-images\/[0-9a-f-]+$/u);

    const plain = await thought(author, 'خاطرة بلا صور');
    expect((await posts.getPost(plain.id, null))?.images).toEqual([]);
  });

  it('counts newer posts in a source, leaving out the viewer’s own', async () => {
    const reader = await user('القارئ');
    const writer = await user('الكاتب');
    const first = await thought(writer, 'أول');
    const since = { createdAt: first.createdAt, id: first.id };
    const discover = { type: 'feed', tab: 'discover' } as const;
    const following = { type: 'feed', tab: 'following' } as const;

    expect(await posts.countNewerPosts(discover, reader, since)).toBe(0);
    await thought(writer, 'ثان');
    await thought(reader, 'منشوري');
    expect(await posts.countNewerPosts(discover, reader, since)).toBe(1);
    // Not followed yet: nothing new in «من تتابعهم».
    expect(await posts.countNewerPosts(following, reader, since)).toBe(0);
    await handle.db.insert(schema.follows).values({ followerId: reader, followeeId: writer });
    expect(await posts.countNewerPosts(following, reader, since)).toBe(1);
  });

  it('pages a source with the same cursor rules as the feed', async () => {
    const author = await user('المكثر');
    for (let i = 0; i < posts.FEED_PAGE_SIZE + 3; i += 1) await thought(author, `منشور ${i}`);
    const source = { type: 'profile', authorId: author, tab: 'all' } as const;
    const first = await posts.getSourcePage(source, null, null);
    expect(first.posts).toHaveLength(posts.FEED_PAGE_SIZE);
    expect(first.nextCursor).not.toBeNull();
    const { decodeCursor } = await import('./feed-cursor');
    const second = await posts.getSourcePage(source, null, decodeCursor(first.nextCursor));
    expect(second.posts).toHaveLength(3);
    expect(second.nextCursor).toBeNull();
    const seen = new Set(first.posts.map((post) => post.id));
    expect(second.posts.some((post) => seen.has(post.id))).toBe(false);
  });

  it('puts a followee’s repost in the following feed, labelled and ordered by the repost', async () => {
    const reader = await user('المتابِع');
    const friend = await user('الصديق');
    const stranger = await user('الغريب');
    await handle.db.insert(schema.follows).values({ followerId: reader, followeeId: friend });
    const old = await thought(stranger, 'منشور قديم يستحق');
    const recent = await thought(friend, 'منشور الصديق');
    const following = { type: 'feed', tab: 'following' } as const;

    let feed = await posts.getSourcePage(following, reader, null);
    expect(feed.posts.map((post) => post.id)).not.toContain(old.id);

    const since = { createdAt: recent.createdAt, id: recent.id };
    await handle.db.insert(schema.reposts).values({ userId: friend, postId: old.id });
    expect(await posts.countNewerPosts(following, reader, since)).toBe(1);

    feed = await posts.getSourcePage(following, reader, null);
    expect(feed.posts[0]?.id).toBe(old.id);
    expect(feed.posts[0]?.repostedBy).toMatchObject({ displayName: 'الصديق', isViewer: false });
    expect(feed.posts[0]?.repostCount).toBe(1);
    expect(feed.posts.find((post) => post.id === recent.id)?.repostedBy).toBeNull();

    // The reposter's profile shows it too; the stranger's own post page has no label.
    const profile = await posts.getSourcePage(
      { type: 'profile', authorId: friend, tab: 'all' },
      null,
      null,
    );
    expect(profile.posts[0]?.id).toBe(old.id);
    const page = await posts.getPost(old.id, friend);
    expect(page?.repostedBy).toBeNull();
    expect(page?.viewer.reposted).toBe(true);
  });

  it('shows the quoted post inside a quote, and a gap once it is gone', async () => {
    const author = await user('المقتبَس منه');
    const quoter = await user('المقتبِس');
    const original = await thought(author, 'الأصل');
    const [quote] = await handle.db
      .insert(schema.posts)
      .values({
        authorId: quoter,
        kind: 'thought',
        attribution: 'original',
        body: 'تعليقي',
        quotedPostId: original.id,
      })
      .returning({ id: schema.posts.id });

    let view = await posts.getPost(quote!.id, null);
    expect(view?.quote?.postId).toBe(original.id);
    expect(view?.quote?.post?.body).toBe('الأصل');
    expect(view?.quote?.post?.quote).toBeNull();

    await handle.db
      .update(schema.posts)
      .set({ deletedAt: new Date() })
      .where(sql`${schema.posts.id} = ${original.id}`);
    view = await posts.getPost(quote!.id, null);
    expect(view?.quote).toMatchObject({ postId: original.id, post: null });
  });

  it('suggests active readers the viewer does not follow, block or mute', async () => {
    const viewer = await user('الزائر');
    const active = await user('النشيط');
    const followed = await user('المتبوع');
    const blocked = await user('المحظور');
    const muted = await user('المكتوم');
    await user('الصامت');
    for (const author of [active, active, followed, blocked, muted, viewer]) {
      await thought(author, 'منشور حديث');
    }
    await handle.db.insert(schema.follows).values({ followerId: viewer, followeeId: followed });
    await handle.db.insert(schema.blocks).values({ blockerId: blocked, blockedId: viewer });
    await handle.db.insert(schema.mutes).values({ muterId: viewer, mutedId: muted });

    const suggested = (await community.getSuggestedReaders(viewer, 50)).map((r) => r.userId);
    expect(suggested).toContain(active);
    for (const hidden of [viewer, followed, blocked, muted])
      expect(suggested).not.toContain(hidden);
    // Signed out, anyone who posted lately may be suggested.
    expect((await community.getSuggestedReaders(null, 50)).map((r) => r.userId)).toContain(
      followed,
    );
  });

  it('lists the groups with the most recent posts first', async () => {
    const author = await user('عضو المجموعات');
    const [quiet] = await handle.db
      .insert(schema.groups)
      .values({ name: 'مجموعة هادئة', createdBy: author })
      .returning({ id: schema.groups.id });
    const [busy] = await handle.db
      .insert(schema.groups)
      .values({ name: 'مجموعة نشطة', createdBy: author })
      .returning({ id: schema.groups.id });
    await handle.db.insert(schema.groupMembers).values([
      { groupId: quiet!.id, userId: author },
      { groupId: busy!.id, userId: author },
    ]);
    await thought(author, 'في النشطة', { groupId: busy!.id });
    await thought(author, 'في النشطة مرة أخرى', { groupId: busy!.id });

    const groups = await community.getActiveGroups(10);
    const order = groups.map((group) => group.id);
    expect(order.indexOf(busy!.id)).toBeLessThan(order.indexOf(quiet!.id));
    expect(groups.find((group) => group.id === busy!.id)).toMatchObject({
      memberCount: 1,
      recentPosts: 2,
    });
  });

  it('ranks this week’s verses by likes, reposts and replies, hiding muted authors', async () => {
    const poster = await user('ناقل الأبيات');
    const muted = await user('مكتوم');
    const viewer = await user('متصفح');
    const fans = await Promise.all([user('معجب ١'), user('معجب ٢'), user('معجب ٣')]);
    async function verse(authorId: string, sadr: string) {
      const [row] = await handle.db
        .insert(schema.posts)
        .values({
          authorId,
          kind: 'verse',
          attribution: 'unverified',
          claimedPoet: 'المتنبي',
          poetryLines: [{ sadr, ajuz: 'عجز البيت' }],
        })
        .returning({ id: schema.posts.id });
      return row!.id;
    }
    const quiet = await verse(poster, 'بيت هادئ');
    const liked = await verse(poster, 'بيت أعجب القراء');
    const loud = await verse(muted, 'بيت من حساب مكتوم');
    await handle.db.insert(schema.postReactions).values([
      { postId: liked, userId: fans[0]! },
      { postId: quiet, userId: fans[0]! },
      { postId: loud, userId: fans[0]! },
      { postId: loud, userId: fans[1]! },
      { postId: loud, userId: fans[2]! },
    ]);
    await handle.db.insert(schema.reposts).values({ postId: liked, userId: fans[1]! });
    await handle.db.insert(schema.mutes).values({ muterId: viewer, mutedId: muted });

    const trending = await community.getTrendingVerses(viewer, 50);
    const ids = trending.map((item) => item.postId);
    expect(ids.indexOf(liked)).toBeLessThan(ids.indexOf(quiet));
    expect(ids).not.toContain(loud);
    expect(trending.find((item) => item.postId === liked)).toMatchObject({
      sadr: 'بيت أعجب القراء',
      // The poster's claimed poet is unverified, so the sidebar names no poet.
      poet: null,
      score: 3,
    });
    // Signed out, the muted author's verse leads.
    expect((await community.getTrendingVerses(null, 1))[0]?.postId).toBe(loud);
    // Claimed poets are the poster's word, not the library's: no poet of the week from them.
    expect(await community.getTrendingPoets(viewer)).toEqual([]);
  });
});
