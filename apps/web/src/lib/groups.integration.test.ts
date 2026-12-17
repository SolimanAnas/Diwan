import { randomUUID } from 'node:crypto';
import { createDatabase, schema, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything } from '@workspace/db/seed';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Groups from './groups';

/*
 * The groups directory and a group's page against a real Postgres, in its own
 * database (the test database name + "_groups"): search, activity, member
 * pictures, the founder, and the member list.
 */
const baseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!baseUrl)('groups (integration)', () => {
  let handle: DatabaseHandle;
  let groups: typeof Groups;

  async function user(name: string, { avatar = false }: { avatar?: boolean } = {}) {
    const id = randomUUID();
    await handle.db.insert(schema.users).values({ id, name, email: `${id}@example.test` });
    await handle.db.insert(schema.profiles).values({
      userId: id,
      handle: `u${id.slice(0, 8)}`,
      displayName: name,
      avatarUpdatedAt: avatar ? new Date() : null,
    });
    return id;
  }

  async function group(name: string, ownerId: string, description: string | null = null) {
    const [row] = await handle.db
      .insert(schema.groups)
      .values({ name, description, createdBy: ownerId })
      .returning({ id: schema.groups.id });
    await handle.db
      .insert(schema.groupMembers)
      .values({ groupId: row!.id, userId: ownerId, role: 'owner' });
    return row!.id;
  }

  async function post(authorId: string, groupId: string, extra: { replyToId?: string } = {}) {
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

  beforeAll(async () => {
    const parsed = new URL(baseUrl!);
    const name = `${parsed.pathname.slice(1)}_groups`;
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
  }, 90_000);

  afterAll(async () => {
    await handle?.close();
  });

  it('puts active groups first and counts only top-level visible posts', async () => {
    const owner = await user('مؤسس');
    const quiet = await group('حلقة كبيرة هادئة', owner);
    const busy = await group('حلقة صغيرة نشطة', owner);
    for (const name of ['أ', 'ب', 'ج']) {
      await handle.db
        .insert(schema.groupMembers)
        .values({ groupId: quiet, userId: await user(name) });
    }
    const first = await post(owner, busy);
    await post(owner, busy, { replyToId: first });
    const removed = await post(owner, busy);
    await handle.db
      .update(schema.posts)
      .set({ deletedAt: new Date() })
      .where(sql`${schema.posts.id} = ${removed}`);

    const list = await groups.listGroups(null);
    const order = list.map((g) => g.id);
    expect(order.indexOf(busy)).toBeLessThan(order.indexOf(quiet));
    expect(list.find((g) => g.id === busy)).toMatchObject({ memberCount: 1, recentPosts: 1 });
    expect(list.find((g) => g.id === quiet)).toMatchObject({ memberCount: 4, recentPosts: 0 });
  });

  it('searches names and descriptions, every word, with wildcards taken literally', async () => {
    const owner = await user('باحث');
    const mutanabbi = await group('عشاق المتنبي', owner, 'نقرأ ديوان أبي الطيب');
    const percent = await group('مئة بالمئة 100%', owner);
    await group('شعر البادية', owner);

    const byName = await groups.listGroups(null, { query: 'المتنبي' });
    expect(byName.map((g) => g.id)).toEqual([mutanabbi]);
    const byDescription = await groups.listGroups(null, { query: 'أبي الطيب' });
    expect(byDescription.map((g) => g.id)).toEqual([mutanabbi]);
    expect(await groups.listGroups(null, { query: 'المتنبي البادية' })).toEqual([]);
    expect((await groups.listGroups(null, { query: '100%' })).map((g) => g.id)).toEqual([percent]);
    expect(await groups.listGroups(null, { query: '%' })).toHaveLength(1);
  });

  it('previews members with pictures first, and names the founder on the page', async () => {
    const owner = await user('صاحب الحلقة');
    const id = await group('حلقة الوجوه', owner, 'وصف');
    const pictured = await user('بصورة', { avatar: true });
    const plain = await user('بلا صورة');
    const another = await user('آخر');
    await handle.db.insert(schema.groupMembers).values([
      { groupId: id, userId: plain },
      { groupId: id, userId: pictured },
      { groupId: id, userId: another },
    ]);
    await post(owner, id);

    const detail = await groups.getGroupDetail(id, pictured);
    expect(detail).toMatchObject({
      memberCount: 4,
      postCount: 1,
      recentPosts: 1,
      role: 'member',
      founder: { userId: owner, displayName: 'صاحب الحلقة' },
    });
    expect(detail!.previewMembers).toHaveLength(3);
    expect(detail!.previewMembers[0]!.userId).toBe(pictured);
    expect(detail!.previewMembers[0]!.avatarUrl).toMatch(/^\/api\/avatars\//u);
    expect(await groups.getGroupDetail(randomUUID(), null)).toBeNull();
  });

  it('lists members founder first, with follow state, leaving out blocked people', async () => {
    const owner = await user('المؤسس');
    const id = await group('حلقة الأعضاء', owner);
    const viewer = await user('الزائر');
    const followed = await user('متابَع');
    const blocker = await user('حاجب');
    for (const member of [viewer, followed, blocker]) {
      await handle.db.insert(schema.groupMembers).values({ groupId: id, userId: member });
    }
    await handle.db.insert(schema.follows).values({ followerId: viewer, followeeId: followed });
    await handle.db.insert(schema.blocks).values({ blockerId: blocker, blockedId: viewer });

    const members = await groups.listGroupMembers(id, viewer);
    expect(members[0]).toMatchObject({ userId: owner, role: 'owner' });
    expect(members.map((m) => m.userId)).not.toContain(blocker);
    expect(members.find((m) => m.userId === followed)?.viewerFollows).toBe(true);
    expect(members.find((m) => m.userId === viewer)?.viewerFollows).toBe(false);
    // Signed out, everyone is listed.
    expect(await groups.listGroupMembers(id, null)).toHaveLength(4);
  });

  it('lists a reader’s own groups with their cards', async () => {
    const reader = await user('قارئ');
    const own = await group('حلقتي', reader);
    const mine = await groups.myGroups(reader);
    expect(mine).toEqual([
      expect.objectContaining({ id: own, role: 'owner', memberCount: 1, recentPosts: 0 }),
    ]);
  });
});
