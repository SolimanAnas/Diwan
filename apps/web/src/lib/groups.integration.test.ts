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
  it('lets only the founder change a group’s settings and rules', async () => {
    const owner = await user('مؤسس الإعدادات');
    const member = await user('عضو الإعدادات');
    const id = await group('حلقة قديمة', owner);
    await handle.db.insert(schema.groupMembers).values({ groupId: id, userId: member });
    const settings = {
      name: 'حلقة جديدة',
      description: 'وصف جديد',
      category: 'meter' as const,
      rules: [{ title: 'التزم بالبحر', body: 'انشر ما كان على البحر الطويل.' }],
      visibility: 'open' as const,
    };

    await expect(groups.updateGroup(member, id, settings)).rejects.toMatchObject({
      code: 'forbidden',
    });
    await groups.updateGroup(owner, id, settings);
    const detail = await groups.getGroupDetail(id, owner);
    expect(detail).toMatchObject({
      name: 'حلقة جديدة',
      description: 'وصف جديد',
      category: 'meter',
      rules: settings.rules,
    });

    // Clearing the rules brings back the house rules.
    await groups.updateGroup(owner, id, { ...settings, rules: null });
    expect((await groups.getGroupDetail(id, owner))?.rules).toBeNull();
  });

  it('filters the directory by category', async () => {
    const owner = await user('مؤسس التصنيف');
    const poet = await group('عشاق البحتري', owner);
    await handle.db
      .update(schema.groups)
      .set({ category: 'poet' })
      .where(sql`${schema.groups.id} = ${poet}`);
    const listed = await groups.listGroups(null, { category: 'poet' });
    expect(listed.map((g) => g.id)).toContain(poet);
    expect(listed.every((g) => g.category === 'poet')).toBe(true);
    expect((await groups.listGroups(null, { category: 'region' })).map((g) => g.id)).not.toContain(
      poet,
    );
  });

  it('stores a founder’s cover and icon and clears them again', async () => {
    const owner = await user('مؤسس الصور');
    const stranger = await user('غريب الصور');
    const id = await group('حلقة الصور', owner);
    const image = { mimeType: 'image/jpeg', data: Buffer.from([0xff, 0xd8, 0xff, 0x00]) };

    await expect(groups.setGroupImage(stranger, id, 'icon', image)).rejects.toMatchObject({
      code: 'forbidden',
    });
    const iconUrl = await groups.setGroupImage(owner, id, 'icon', image);
    expect(iconUrl).toMatch(new RegExp(`^/api/group-images/${id}/icon\\?v=\\d+$`));
    await groups.setGroupImage(owner, id, 'cover', image);
    const detail = await groups.getGroupDetail(id, null);
    expect(detail?.iconUrl).toBe(iconUrl);
    expect(detail?.coverUrl).toMatch(/\/cover\?v=/u);
    expect((await groups.getGroupImage(id, 'icon'))?.mimeType).toBe('image/jpeg');

    await groups.removeGroupImage(owner, id, 'icon');
    expect((await groups.getGroupDetail(id, null))?.iconUrl).toBeNull();
    expect(await groups.getGroupImage(id, 'icon')).toBeNull();
  });

  it('deletes a group only for its founder typing its name, keeping its posts', async () => {
    const owner = await user('مؤسس الحذف');
    const member = await user('عضو الحذف');
    const id = await group('حلقة تُحذف', owner);
    await handle.db.insert(schema.groupMembers).values({ groupId: id, userId: member });
    const postId = await post(owner, id);

    await expect(groups.deleteGroup(member, id, 'حلقة تُحذف')).rejects.toMatchObject({
      code: 'forbidden',
    });
    await expect(groups.deleteGroup(owner, id, 'حلقة')).rejects.toMatchObject({
      code: 'name_mismatch',
    });
    await groups.deleteGroup(owner, id, '  حلقة   تُحذف ');
    expect(await groups.getGroup(id, null)).toBeNull();
    const [kept] = await handle.db
      .select({ groupId: schema.posts.groupId })
      .from(schema.posts)
      .where(sql`${schema.posts.id} = ${postId}`);
    expect(kept).toEqual({ groupId: null });
  });

  it('lets the founder appoint admins and moderators, each acting only below their rank', async () => {
    const owner = await user('مؤسس الأدوار');
    const admin = await user('مشرف الأدوار');
    const mod = await user('منسق الأدوار');
    const member = await user('عضو الأدوار');
    const id = await group('حلقة الأدوار', owner);
    await handle.db.insert(schema.groupMembers).values([
      { groupId: id, userId: admin },
      { groupId: id, userId: mod },
      { groupId: id, userId: member },
    ]);

    await groups.setMemberRole(owner, id, admin, 'admin');
    await groups.setMemberRole(admin, id, mod, 'moderator');
    await expect(groups.setMemberRole(admin, id, member, 'admin')).rejects.toMatchObject({
      code: 'not_allowed',
    });
    await expect(groups.setMemberRole(mod, id, member, 'moderator')).rejects.toMatchObject({
      code: 'not_allowed',
    });
    await expect(groups.setMemberRole(member, id, mod, 'member')).rejects.toMatchObject({
      code: 'not_allowed',
    });
    await expect(groups.removeMember(admin, id, owner)).rejects.toMatchObject({
      code: 'not_allowed',
    });
    await expect(groups.removeMember(mod, id, admin)).rejects.toMatchObject({
      code: 'not_allowed',
    });

    const list = await groups.listGroupMembers(id, null);
    expect(list.map((person) => person.role)).toEqual(['owner', 'admin', 'moderator', 'member']);

    await groups.removeMember(mod, id, member);
    expect(await groups.groupRole(id, member)).toBeNull();
    await groups.joinGroup(member, id);
    expect(await groups.groupRole(id, member)).toBe('member');
  });

  it('keeps a banned reader out until the ban is lifted', async () => {
    const owner = await user('مؤسس الحظر');
    const troll = await user('محظور');
    const id = await group('حلقة الحظر', owner);
    await handle.db.insert(schema.groupMembers).values({ groupId: id, userId: troll });
    const postId = await post(troll, id);

    await groups.removeMember(owner, id, troll, { ban: true });
    expect(await groups.groupRole(id, troll)).toBeNull();
    await expect(groups.joinGroup(troll, id)).rejects.toMatchObject({ code: 'banned' });
    expect((await groups.listGroupBans(id)).map((ban) => ban.displayName)).toEqual(['محظور']);
    const [kept] = await handle.db
      .select({ groupId: schema.posts.groupId })
      .from(schema.posts)
      .where(sql`${schema.posts.id} = ${postId}`);
    expect(kept).toEqual({ groupId: id });

    await groups.unbanMember(owner, id, troll);
    expect(await groups.listGroupBans(id)).toEqual([]);
    await groups.joinGroup(troll, id);
    expect(await groups.groupRole(id, troll)).toBe('member');
  });

  it('pins up to three posts for admins, and lets moderators take a post out', async () => {
    const owner = await user('مؤسس التثبيت');
    const mod = await user('منسق التثبيت');
    const id = await group('حلقة التثبيت', owner);
    const other = await group('حلقة أخرى للتثبيت', owner);
    await handle.db
      .insert(schema.groupMembers)
      .values({ groupId: id, userId: mod, role: 'moderator' });
    const [a, b, c, d] = [
      await post(owner, id),
      await post(owner, id),
      await post(owner, id),
      await post(owner, id),
    ];
    const elsewhere = await post(owner, other);

    await expect(groups.setGroupPin(mod, id, a!, true)).rejects.toMatchObject({
      code: 'not_allowed',
    });
    await expect(groups.setGroupPin(owner, id, elsewhere, true)).rejects.toMatchObject({
      code: 'post_not_in_group',
    });
    await groups.setGroupPin(owner, id, a!, true);
    await groups.setGroupPin(owner, id, b!, true);
    await groups.setGroupPin(owner, id, c!, true);
    await groups.setGroupPin(owner, id, c!, true);
    await expect(groups.setGroupPin(owner, id, d!, true)).rejects.toMatchObject({
      code: 'pin_limit',
    });
    expect(new Set(await groups.groupPinnedIds(id))).toEqual(new Set([a, b, c]));

    await groups.takePostOutOfGroup(mod, id, b!);
    expect(new Set(await groups.groupPinnedIds(id))).toEqual(new Set([a, c]));
    const [moved] = await handle.db
      .select({ groupId: schema.posts.groupId })
      .from(schema.posts)
      .where(sql`${schema.posts.id} = ${b}`);
    expect(moved).toEqual({ groupId: null });

    await groups.setGroupPin(owner, id, a!, false);
    expect(await groups.groupPinnedIds(id)).toEqual([c]);
  });
});
