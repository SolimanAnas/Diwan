import { randomUUID } from 'node:crypto';
import { createDatabase, schema, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything } from '@workspace/db/seed';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Notifications from './notifications';
import type * as Posts from './posts';

/*
 * Muting against a real Postgres, in its own database (the test database name + "_mutes").
 * A mute is one-way and quiet: feeds and social notifications change for the muter only.
 */
const baseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!baseUrl)('mutes (integration)', () => {
  let handle: DatabaseHandle;
  let posts: typeof Posts;
  let notifications: typeof Notifications;

  async function user(name: string) {
    const id = randomUUID();
    await handle.db.insert(schema.users).values({ id, name, email: `${id}@example.test` });
    await handle.db
      .insert(schema.profiles)
      .values({ userId: id, handle: `u${id.slice(0, 8)}`, displayName: name });
    return id;
  }

  async function thought(authorId: string, body: string) {
    const [row] = await handle.db
      .insert(schema.posts)
      .values({ authorId, kind: 'thought', attribution: 'original', body })
      .returning({ id: schema.posts.id });
    return row!.id;
  }

  const mute = (muterId: string, mutedId: string) =>
    handle.db.insert(schema.mutes).values({ muterId, mutedId });

  const ids = (page: Posts.PostPage) => page.posts.map((post) => post.id);

  beforeAll(async () => {
    const parsed = new URL(baseUrl!);
    const name = `${parsed.pathname.slice(1)}_mutes`;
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
    notifications = await import('./notifications');
  }, 90_000);

  afterAll(async () => {
    await handle?.close();
  });

  it('takes a muted reader out of the muter’s feeds only', async () => {
    const muter = await user('الكاتم');
    const muted = await user('المكتوم');
    const other = await user('الثالث');
    const post = await thought(muted, 'خاطرة من المكتوم');
    await handle.db.insert(schema.follows).values({ followerId: muter, followeeId: muted });
    await mute(muter, muted);

    expect(ids(await posts.getDiscoverFeed(muter, null))).not.toContain(post);
    expect(ids(await posts.getFollowingFeed(muter, null))).not.toContain(post);
    // Everyone else, and the muted reader, still see it.
    expect(ids(await posts.getDiscoverFeed(other, null))).toContain(post);
    expect(ids(await posts.getDiscoverFeed(null, null))).toContain(post);
    expect(ids(await posts.getDiscoverFeed(muted, null))).toContain(post);
    // The profile and a direct link stay readable for the muter.
    expect(ids(await posts.getProfilePosts(muted, muter, null))).toContain(post);
    expect(await posts.getPost(post, muter)).not.toBeNull();

    const relationship = await posts.getRelationship(muted, muter);
    expect(relationship.viewerMuted).toBe(true);
    expect((await posts.getRelationship(muter, muted)).viewerMuted).toBe(false);
    expect((await posts.getMutedAccounts(muter)).map((a) => a.userId)).toEqual([muted]);
  });

  it('silences social notifications from a muted reader but never duel ones', async () => {
    const muter = await user('المستلم');
    const muted = await user('المزعج');
    const friend = await user('الصديق');
    const post = await thought(muter, 'منشور يُعجب به');
    // One like notification from before the mute, then the mute.
    await notifications.notify({
      recipientId: muter,
      actorId: muted,
      kind: 'like',
      postId: post,
      groupKey: `like:${post}`,
    });
    expect(await notifications.unreadNotificationCount(muter)).toBe(1);
    await mute(muter, muted);
    expect(await notifications.unreadNotificationCount(muter)).toBe(0);

    await notifications.notify(
      { recipientId: muter, actorId: muted, kind: 'follow', groupKey: `follow:${muted}` },
      { recipientId: muter, actorId: muted, kind: 'reply', postId: post },
      { recipientId: muter, actorId: muted, kind: 'duel_result' },
      { recipientId: muter, actorId: friend, kind: 'follow', groupKey: `follow:${friend}` },
    );
    const rows = await handle.db
      .select({ kind: schema.notifications.kind, actorId: schema.notifications.actorId })
      .from(schema.notifications)
      .where(sql`${schema.notifications.recipientId} = ${muter}`);
    const fromMuted = rows.filter((row) => row.actorId === muted).map((row) => row.kind);
    expect(fromMuted.sort()).toEqual(['duel_result', 'like']);
    // Visible now: the duel result and the friend's follow.
    expect(await notifications.unreadNotificationCount(muter)).toBe(2);
  });

  it('cannot mute oneself', async () => {
    const reader = await user('الوحيد');
    await expect(mute(reader, reader)).rejects.toThrow();
  });
});
