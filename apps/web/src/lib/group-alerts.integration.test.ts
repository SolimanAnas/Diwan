import { randomUUID } from 'node:crypto';
import { createDatabase, schema, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything } from '@workspace/db/seed';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Groups from './groups';
import type * as Notifications from './notifications';
import type * as Posts from './posts';

/*
 * Alerts for new posts in a group and muting a group, against a real Postgres in their own
 * database (the test database name + "_group_alerts").
 */
const baseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!baseUrl)('group alerts and mutes (integration)', () => {
  let handle: DatabaseHandle;
  let groups: typeof Groups;
  let posts: typeof Posts;
  let notifications: typeof Notifications;

  async function user(name: string) {
    const id = randomUUID();
    await handle.db.insert(schema.users).values({ id, name, email: `${id}@example.test` });
    const userHandle = `u${id.slice(0, 8)}`;
    await handle.db
      .insert(schema.profiles)
      .values({ userId: id, handle: userHandle, displayName: name });
    return { id, handle: userHandle };
  }

  async function openGroup(ownerId: string, name = 'حلقة المتنبي') {
    const [row] = await handle.db
      .insert(schema.groups)
      .values({ name, createdBy: ownerId })
      .returning({ id: schema.groups.id });
    await handle.db
      .insert(schema.groupMembers)
      .values({ groupId: row!.id, userId: ownerId, role: 'owner' });
    return row!.id;
  }

  async function addMember(groupId: string, userId: string) {
    await handle.db.insert(schema.groupMembers).values({ groupId, userId });
  }

  async function post(
    authorId: string,
    groupId: string | null,
    extra: Partial<typeof schema.posts.$inferInsert> = {},
  ) {
    const [row] = await handle.db
      .insert(schema.posts)
      .values({
        authorId,
        groupId,
        kind: 'thought',
        attribution: 'original',
        body: 'خاطرة',
        ...extra,
      })
      .returning({ id: schema.posts.id });
    return row!.id;
  }

  async function groupAlerts(userId: string) {
    return (await notifications.listNotifications(userId)).filter(
      (item) => item.kind === 'group_post',
    );
  }

  async function discover(viewerId: string) {
    return (await posts.getDiscoverFeed(viewerId, null)).posts.map((p) => p.id);
  }

  beforeAll(async () => {
    const parsed = new URL(baseUrl!);
    const name = `${parsed.pathname.slice(1)}_group_alerts`;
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
    groups = await import('./groups');
    posts = await import('./posts');
    notifications = await import('./notifications');
  }, 90_000);

  afterAll(async () => {
    await handle?.close();
  });

  it('alerts only members who turned alerts on, folding unread alerts per group', async () => {
    const owner = await user('مؤسس');
    const keen = await user('متابع');
    const quiet = await user('هادئ');
    const outsider = await user('غريب');
    const id = await openGroup(owner.id);
    await addMember(id, keen.id);
    await addMember(id, quiet.id);

    expect((await groups.getGroupDetail(id, keen.id))?.viewerNotifyPosts).toBe(false);
    await expect(groups.setGroupPostAlerts(outsider.id, id, true)).rejects.toMatchObject({
      code: 'not_member',
    });
    await groups.setGroupPostAlerts(keen.id, id, true);
    await groups.setGroupPostAlerts(owner.id, id, true);
    expect((await groups.getGroupDetail(id, keen.id))?.viewerNotifyPosts).toBe(true);

    const first = await post(owner.id, id);
    await groups.notifyGroupPost(id, first, owner.id);
    let alerts = await groupAlerts(keen.id);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ postId: first, group: { id }, data: { count: 1 } });
    expect(await groupAlerts(quiet.id)).toEqual([]);
    expect(await groupAlerts(owner.id)).toEqual([]);

    // A second post refreshes the unread alert: newest post and author, one more in the count.
    const second = await post(quiet.id, id);
    await groups.notifyGroupPost(id, second, quiet.id);
    alerts = await groupAlerts(keen.id);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ postId: second, data: { count: 2 } });
    expect(alerts[0]!.actor?.handle).toBe(quiet.handle);
    expect(await groupAlerts(owner.id)).toHaveLength(1);

    // Once read, the next post starts a fresh alert.
    await notifications.markAllNotificationsRead(keen.id);
    const third = await post(owner.id, id);
    await groups.notifyGroupPost(id, third, owner.id);
    alerts = await groupAlerts(keen.id);
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toMatchObject({ postId: third, unread: true, data: { count: 1 } });

    // Turned off: no more alerts.
    await groups.setGroupPostAlerts(keen.id, id, false);
    await groups.notifyGroupPost(id, await post(owner.id, id), owner.id);
    expect(await groupAlerts(keen.id)).toHaveLength(2);
  });

  it('skips members who muted or block the author', async () => {
    const owner = await user('مؤسسة');
    const muter = await user('كاتم');
    const blocker = await user('حاجب');
    const id = await openGroup(owner.id);
    await addMember(id, muter.id);
    await addMember(id, blocker.id);
    await groups.setGroupPostAlerts(muter.id, id, true);
    await groups.setGroupPostAlerts(blocker.id, id, true);
    await handle.db.insert(schema.mutes).values({ muterId: muter.id, mutedId: owner.id });
    await handle.db.insert(schema.blocks).values({ blockerId: blocker.id, blockedId: owner.id });

    await groups.notifyGroupPost(id, await post(owner.id, id), owner.id);
    expect(await groupAlerts(muter.id)).toEqual([]);
    expect(await groupAlerts(blocker.id)).toEqual([]);
  });

  it('keeps a muted group out of the مجلس tabs but not off its own page', async () => {
    const owner = await user('مؤسس');
    const reader = await user('قارئ');
    const id = await openGroup(owner.id, 'حلقة البحتري');
    const other = await openGroup(owner.id, 'حلقة أبي تمام');
    await addMember(id, reader.id);
    await handle.db.insert(schema.follows).values({ followerId: reader.id, followeeId: owner.id });
    const inGroup = await post(owner.id, id);
    const inOther = await post(owner.id, other);
    const plain = await post(owner.id, null);
    const own = await post(reader.id, id);

    expect(await discover(reader.id)).toEqual(expect.arrayContaining([inGroup, inOther, plain]));
    await groups.setGroupMuted(reader.id, id, true);
    expect((await groups.getGroupDetail(id, reader.id))?.viewerMuted).toBe(true);

    const seen = await discover(reader.id);
    expect(seen).not.toContain(inGroup);
    expect(seen).not.toContain(own);
    expect(seen).toEqual(expect.arrayContaining([inOther, plain]));
    const following = (await posts.getFollowingFeed(reader.id, null)).posts.map((p) => p.id);
    expect(following).not.toContain(inGroup);
    expect(following).toContain(plain);
    const mine = await posts.getSourcePage({ type: 'feed', tab: 'mine' }, reader.id, null);
    expect(mine.posts.map((p) => p.id)).toContain(own);
    const page = (await posts.getGroupPosts(id, reader.id, null)).posts.map((p) => p.id);
    expect(page).toEqual(expect.arrayContaining([inGroup, own]));
    // Other readers are not affected.
    expect(await discover(owner.id)).toContain(inGroup);

    expect((await groups.listMutedGroups(reader.id)).map((g) => g.name)).toEqual(['حلقة البحتري']);
    await groups.setGroupMuted(reader.id, id, false);
    expect(await discover(reader.id)).toContain(inGroup);
    expect(await groups.listMutedGroups(reader.id)).toEqual([]);
  });

  it('turns alerts off on mute, and unmutes when alerts go back on', async () => {
    const owner = await user('مؤسس');
    const reader = await user('قارئة');
    const id = await openGroup(owner.id);
    await addMember(id, reader.id);
    await groups.setGroupPostAlerts(reader.id, id, true);

    await groups.setGroupMuted(reader.id, id, true);
    let detail = await groups.getGroupDetail(id, reader.id);
    expect(detail).toMatchObject({ viewerMuted: true, viewerNotifyPosts: false });

    await groups.setGroupPostAlerts(reader.id, id, true);
    detail = await groups.getGroupDetail(id, reader.id);
    expect(detail).toMatchObject({ viewerMuted: false, viewerNotifyPosts: true });

    // Muting twice is harmless; a group that is gone cannot be muted.
    await groups.setGroupMuted(reader.id, id, true);
    await groups.setGroupMuted(reader.id, id, true);
    await expect(groups.setGroupMuted(reader.id, randomUUID(), true)).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});
