import { randomUUID } from 'node:crypto';
import { createDatabase, schema, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything } from '@workspace/db/seed';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type * as PostImage from '../app/api/post-images/[id]/route';
import type * as AudioAccess from './audio-access';
import type * as GroupAccess from './group-access';
import type * as Groups from './groups';
import type * as Notifications from './notifications';
import type * as Posts from './posts';
import type { Viewer } from './viewer';
import type * as Voice from './voice';

// The picture route is called as a signed-out visitor.
vi.mock('./viewer', () => ({ getViewer: async () => null }));

/*
 * Private groups against a real Postgres, in their own database (the test database name +
 * "_private_groups"): who can read their posts, join requests, invites, invite links, and
 * opening a private group.
 */
const baseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!baseUrl)('private groups (integration)', () => {
  let handle: DatabaseHandle;
  let groups: typeof Groups;
  let posts: typeof Posts;
  let notifications: typeof Notifications;
  let access: typeof GroupAccess;
  let audio: typeof AudioAccess;
  let imageRoute: typeof PostImage;
  let voice: typeof Voice;

  async function user(name: string) {
    const id = randomUUID();
    await handle.db.insert(schema.users).values({ id, name, email: `${id}@example.test` });
    const userHandle = `u${id.slice(0, 8)}`;
    await handle.db
      .insert(schema.profiles)
      .values({ userId: id, handle: userHandle, displayName: name });
    return { id, handle: userHandle };
  }

  async function privateGroup(ownerId: string) {
    const [row] = await handle.db
      .insert(schema.groups)
      .values({ name: 'حلقة خاصة', createdBy: ownerId, visibility: 'private' })
      .returning({ id: schema.groups.id });
    await handle.db
      .insert(schema.groupMembers)
      .values({ groupId: row!.id, userId: ownerId, role: 'owner' });
    return row!.id;
  }

  async function addMember(
    groupId: string,
    userId: string,
    role: 'member' | 'moderator' = 'member',
  ) {
    await handle.db.insert(schema.groupMembers).values({ groupId, userId, role });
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

  async function kinds(userId: string) {
    return (await notifications.listNotifications(userId)).map((item) => item.kind);
  }

  beforeAll(async () => {
    const parsed = new URL(baseUrl!);
    const name = `${parsed.pathname.slice(1)}_private_groups`;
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
    access = await import('./group-access');
    audio = await import('./audio-access');
    voice = await import('./voice');
    imageRoute = await import('../app/api/post-images/[id]/route');
  }, 90_000);

  afterAll(async () => {
    await handle?.close();
  });

  it('shows a private group’s posts and replies only to its members and their authors', async () => {
    const owner = await user('مؤسس');
    const member = await user('عضو');
    const outsider = await user('غريب');
    const id = await privateGroup(owner.id);
    await addMember(id, member.id);
    const root = await post(owner.id, id);
    const reply = await post(member.id, null, { replyToId: root, threadRootId: root });

    expect((await posts.getGroupPosts(id, member.id, null)).posts.map((p) => p.id)).toEqual([root]);
    expect((await posts.getGroupPosts(id, outsider.id, null)).posts).toEqual([]);
    expect((await posts.getGroupPosts(id, null, null)).posts).toEqual([]);
    expect(await posts.getPost(root, outsider.id)).toBeNull();
    expect(await posts.getPost(reply, outsider.id)).toBeNull();
    expect(await posts.getPost(reply, member.id)).not.toBeNull();
    const seen = await posts.getPost(root, member.id);
    expect(seen?.group).toMatchObject({ id, private: true });

    // A member who leaves keeps their own reply, but not the rest.
    await groups.leaveGroup(member.id, id);
    expect(await posts.getPost(root, member.id)).toBeNull();
    expect(await posts.getPost(reply, member.id)).not.toBeNull();
  });

  it('takes join requests to the managers and lets them accept or decline', async () => {
    const owner = await user('مؤسسة');
    const asker = await user('سائل');
    const other = await user('آخر');
    const id = await privateGroup(owner.id);

    await expect(groups.joinGroup(asker.id, id)).rejects.toMatchObject({ code: 'private' });
    expect(await groups.requestToJoin(asker.id, id)).toBe('requested');
    expect(await groups.requestToJoin(other.id, id)).toBe('requested');
    expect((await groups.getGroupDetail(id, asker.id))?.viewerRequested).toBe(true);
    expect((await groups.listJoinRequests(id)).map((r) => r.userId)).toEqual([asker.id, other.id]);
    const ownerNews = await notifications.listNotifications(owner.id);
    expect(ownerNews.filter((n) => n.kind === 'group_request')).toHaveLength(1);
    expect(ownerNews[0]?.group).toMatchObject({ id, name: 'حلقة خاصة' });

    await expect(groups.answerJoinRequest(asker.id, id, other.id, true)).rejects.toMatchObject({
      code: 'not_allowed',
    });
    await groups.answerJoinRequest(owner.id, id, asker.id, true);
    await groups.answerJoinRequest(owner.id, id, other.id, false);
    expect(await groups.groupRole(id, asker.id)).toBe('member');
    expect(await groups.groupRole(id, other.id)).toBeNull();
    expect(await groups.listJoinRequests(id)).toEqual([]);
    expect(await kinds(asker.id)).toContain('group_approved');
    expect(await kinds(other.id)).not.toContain('group_approved');

    // A withdrawn request is gone.
    await groups.requestToJoin(other.id, id);
    await groups.cancelJoinRequest(other.id, id);
    expect(await groups.listJoinRequests(id)).toEqual([]);
  });

  it('invites readers by handle, letting in at once anyone who had asked', async () => {
    const owner = await user('مؤسس الدعوات');
    const guest = await user('ضيف');
    const asker = await user('طالب');
    const banned = await user('محظور');
    const id = await privateGroup(owner.id);
    await handle.db
      .insert(schema.groupBans)
      .values({ groupId: id, userId: banned.id, bannedBy: owner.id });

    expect(await groups.inviteToGroup(owner.id, id, `@${guest.handle.toUpperCase()}`)).toBe(
      'invited',
    );
    expect(await kinds(guest.id)).toContain('group_invite');
    expect((await groups.getGroupDetail(id, guest.id))?.viewerInvited).toBe(true);
    await groups.joinGroup(guest.id, id);
    expect(await groups.groupRole(id, guest.id)).toBe('member');

    await groups.requestToJoin(asker.id, id);
    expect(await groups.inviteToGroup(owner.id, id, asker.handle)).toBe('joined');
    expect(await groups.groupRole(id, asker.id)).toBe('member');

    await expect(groups.inviteToGroup(owner.id, id, guest.handle)).rejects.toMatchObject({
      code: 'already_member',
    });
    await expect(groups.inviteToGroup(owner.id, id, banned.handle)).rejects.toMatchObject({
      code: 'cannot_invite',
    });
    await expect(groups.inviteToGroup(owner.id, id, 'nobody_here')).rejects.toMatchObject({
      code: 'user_not_found',
    });
    await expect(groups.inviteToGroup(guest.id, id, banned.handle)).rejects.toMatchObject({
      code: 'not_allowed',
    });

    // A declined invite no longer lets the reader in.
    const later = await user('متأخر');
    await groups.inviteToGroup(owner.id, id, later.handle);
    await groups.declineInvite(later.id, id);
    await expect(groups.joinGroup(later.id, id)).rejects.toMatchObject({ code: 'private' });
  });

  it('lets the founder and admins run an invite link that can be renewed or switched off', async () => {
    const owner = await user('صاحب الرابط');
    const moderator = await user('منسق');
    const reader = await user('قارئ');
    const second = await user('ثان');
    const id = await privateGroup(owner.id);
    await addMember(id, moderator.id, 'moderator');

    await expect(groups.setGroupInviteLink(moderator.id, id, true)).rejects.toMatchObject({
      code: 'not_allowed',
    });
    expect(await groups.groupInviteCode(id, moderator.id)).toBeNull();
    const code = await groups.setGroupInviteLink(owner.id, id, true);
    expect(code).toMatch(/^[A-Za-z0-9]{12}$/u);
    expect(await groups.groupInviteCode(id, owner.id)).toBe(code);
    expect(await groups.inviteCodeWorks(id, code!)).toBe(true);

    await groups.joinGroup(reader.id, id, { code: code! });
    expect(await groups.groupRole(id, reader.id)).toBe('member');

    const renewed = await groups.setGroupInviteLink(owner.id, id, true);
    expect(renewed).not.toBe(code);
    await expect(groups.joinGroup(second.id, id, { code: code! })).rejects.toMatchObject({
      code: 'invite_invalid',
    });
    await groups.setGroupInviteLink(owner.id, id, false);
    await expect(groups.joinGroup(second.id, id, { code: renewed! })).rejects.toMatchObject({
      code: 'invite_invalid',
    });
  });

  it('opens only after a day of notice, and keeps earlier posts with the members of that time', async () => {
    const owner = await user('فاتح');
    const member = await user('عضو قديم');
    const asker = await user('منتظر');
    const id = await privateGroup(owner.id);
    await addMember(id, member.id);
    await groups.requestToJoin(asker.id, id);
    const old = await post(member.id, id);
    const oldReply = await post(member.id, null, { replyToId: old, threadRootId: old });
    const settings = { name: 'حلقة', description: null, category: null, rules: null };

    // Saving the settings form cannot open it, nor can confirming without the notice.
    await expect(
      groups.updateGroup(owner.id, id, { ...settings, visibility: 'open' }),
    ).rejects.toMatchObject({ code: 'opening_needs_notice' });
    await expect(groups.completeOpening(owner.id, id)).rejects.toMatchObject({
      code: 'opening_needs_notice',
    });
    await expect(groups.announceOpening(member.id, id)).rejects.toMatchObject({
      code: 'forbidden',
    });

    await groups.announceOpening(owner.id, id);
    await groups.announceOpening(owner.id, id);
    expect((await kinds(member.id)).filter((kind) => kind === 'group_opening')).toHaveLength(1);
    expect(await kinds(owner.id)).not.toContain('group_opening');
    expect((await groups.getGroupDetail(id, member.id))!.opensFrom).toBeInstanceOf(Date);
    expect((await groups.getGroupDetail(id, asker.id))!.opensFrom).toBeNull();
    await expect(groups.completeOpening(owner.id, id)).rejects.toMatchObject({
      code: 'opening_too_soon',
    });

    // Taking it back withdraws the notice, and the day starts again.
    await groups.cancelOpening(owner.id, id);
    expect(await kinds(member.id)).not.toContain('group_opening');
    await groups.announceOpening(owner.id, id);
    const backdate = (hours: number) =>
      handle.db
        .update(schema.groups)
        .set({ openingAnnouncedAt: new Date(Date.now() - hours * 3_600_000) })
        .where(eq(schema.groups.id, id));
    await backdate(23.9);
    await expect(groups.completeOpening(owner.id, id)).rejects.toMatchObject({
      code: 'opening_too_soon',
    });
    await backdate(24.1);
    await groups.completeOpening(owner.id, id);

    expect((await groups.getGroupDetail(id, null))!.visibility).toBe('open');
    expect(await groups.groupRole(id, asker.id)).toBe('member');
    expect(await groups.listJoinRequests(id)).toEqual([]);
    expect(await kinds(asker.id)).toContain('group_approved');

    // Old thread: the founder and the old member; not a visitor, nor someone let in since.
    const late = await user('منضم لاحقًا');
    await groups.joinGroup(late.id, id);
    const lateReply = await post(owner.id, null, { replyToId: old, threadRootId: old });
    for (const postId of [old, oldReply, lateReply]) {
      expect(await posts.getPost(postId, owner.id)).not.toBeNull();
      expect(await posts.getPost(postId, member.id)).not.toBeNull();
      for (const reader of [null, asker.id, late.id]) {
        expect(await posts.getPost(postId, reader)).toBeNull();
      }
    }
    // It still cannot be quoted or reposted out of the group.
    expect((await posts.getPost(old, member.id))!.group).toMatchObject({ private: true });
    const fresh = await post(owner.id, id);
    expect((await posts.getPost(fresh, null))!.group).toMatchObject({ private: false });

    // Taken out of the group, an old post is deleted; a new one stays in the majlis.
    const another = await post(owner.id, id, { membersOnlyUntil: new Date() });
    await groups.takePostOutOfGroup(owner.id, id, another);
    expect(await posts.getPost(another, owner.id)).toBeNull();
    await groups.takePostOutOfGroup(owner.id, id, fresh);
    expect(await posts.getPost(fresh, null)).not.toBeNull();

    // Private again, then opened again: posts keep their first audience.
    await groups.updateGroup(owner.id, id, { ...settings, visibility: 'private' });
    expect(await posts.getPost(old, asker.id)).toBeNull();
    await backdate(25);
    await groups.completeOpening(owner.id, id);
    expect(await posts.getPost(old, asker.id)).toBeNull();
    expect(await posts.getPost(old, member.id)).not.toBeNull();

    // Deleting the opened group deletes what was private and keeps what was not.
    const open = await post(owner.id, id);
    await groups.deleteGroup(owner.id, id, 'حلقة');
    for (const postId of [old, oldReply, lateReply]) {
      expect(await posts.getPost(postId, null)).toBeNull();
      expect(await posts.getPost(postId, member.id)).toBeNull();
    }
    expect(await posts.getPost(open, null)).not.toBeNull();
  });

  it('a post being published while the group opens stays private', async () => {
    const owner = await user('متزامن');
    const id = await privateGroup(owner.id);
    await handle.db
      .update(schema.groups)
      .set({ openingAnnouncedAt: new Date(Date.now() - 25 * 3_600_000) })
      .where(eq(schema.groups.id, id));
    let opening: Promise<void> | undefined;
    const postId = await handle.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(schema.posts)
        .values({
          authorId: owner.id,
          groupId: id,
          kind: 'thought',
          attribution: 'original',
          body: 'خ',
        })
        .returning({ id: schema.posts.id });
      opening = groups.completeOpening(owner.id, id);
      await new Promise((resolve) => setTimeout(resolve, 300));
      return row!.id;
    });
    await opening;
    expect((await groups.getGroupDetail(id, null))!.visibility).toBe('open');
    expect(await posts.getPost(postId, null)).toBeNull();
  });

  it('deletes posts taken out of a private group', async () => {
    const owner = await user('مزيل');
    const id = await privateGroup(owner.id);
    const removed = await post(owner.id, id);
    await groups.takePostOutOfGroup(owner.id, id, removed);
    const [row] = await handle.db
      .select({ deletedAt: schema.posts.deletedAt, groupId: schema.posts.groupId })
      .from(schema.posts)
      .where(eq(schema.posts.id, removed));
    expect(row?.deletedAt).not.toBeNull();
    expect(row?.groupId).toBe(id);
  });

  it('deleting a private group deletes its posts and every reply, instead of publishing them', async () => {
    const owner = await user('مؤسس المحذوفة');
    const member = await user('عضو المحذوفة');
    const outsider = await user('عابر');
    const id = await privateGroup(owner.id);
    const other = await privateGroup(owner.id);
    await addMember(id, member.id);
    await voice.grantConsent(member.id, 'audio_public_sharing');
    const consent = await voice.activePublicSharingConsent(member.id);
    const [asset] = await handle.db
      .insert(schema.audioAssets)
      .values({
        ownerId: member.id,
        purpose: 'reply',
        storageKey: randomUUID(),
        mimeType: 'audio/webm',
        status: 'ready',
        visibility: 'public',
        consentId: consent!.id,
      })
      .returning({ id: schema.audioAssets.id, ownerId: schema.audioAssets.ownerId });

    const root = await post(owner.id, id);
    const reply = await post(member.id, null, { replyToId: root, threadRootId: root });
    const nested = await post(owner.id, null, { replyToId: reply, threadRootId: root });
    const recited = await post(member.id, null, {
      replyToId: root,
      threadRootId: root,
      kind: 'recitation',
      audioAssetId: asset!.id,
    });
    // The replies under a post its author had already deleted.
    const removed = await post(owner.id, id, { deletedAt: new Date('2026-01-01T00:00:00Z') });
    const orphan = await post(member.id, null, { replyToId: removed, threadRootId: removed });
    const [picture] = await handle.db
      .insert(schema.postImages)
      .values({
        ownerId: owner.id,
        postId: root,
        mimeType: 'image/jpeg',
        width: 1,
        height: 1,
        data: Buffer.from([0xff, 0xd8, 0xff]),
      })
      .returning({ id: schema.postImages.id });
    // Neither an ordinary post nor another private group is touched.
    const elsewhere = await post(member.id, null);
    const elsewhereReply = await post(owner.id, null, {
      replyToId: elsewhere,
      threadRootId: elsewhere,
    });
    const otherPost = await post(owner.id, other);

    const ownerViewer = { user: { id: owner.id, role: 'user' } } as Viewer;
    expect(await audio.mayListen(asset!, ownerViewer)).toBe(true);

    await groups.deleteGroup(owner.id, id, 'حلقة خاصة');

    expect(await groups.getGroup(id, owner.id)).toBeNull();
    for (const postId of [root, reply, nested, recited, removed, orphan]) {
      for (const reader of [null, outsider.id, member.id, owner.id]) {
        expect(await posts.getPost(postId, reader)).toBeNull();
      }
    }
    expect(await audio.mayListen(asset!, null)).toBe(false);
    expect(await audio.mayListen(asset!, ownerViewer)).toBe(false);
    const image = await imageRoute.GET(new Request('http://localhost:3999/'), {
      params: Promise.resolve({ id: picture!.id }),
    });
    expect(image.status).toBe(404);
    const [earlier] = await handle.db
      .select({ deletedAt: schema.posts.deletedAt })
      .from(schema.posts)
      .where(eq(schema.posts.id, removed));
    expect(earlier?.deletedAt?.toISOString()).toBe('2026-01-01T00:00:00.000Z');

    expect(await posts.getPost(elsewhere, null)).not.toBeNull();
    expect(await posts.getPost(elsewhereReply, null)).not.toBeNull();
    expect(await posts.getPost(otherPost, owner.id)).not.toBeNull();
    expect(await posts.getPost(otherPost, null)).toBeNull();
  });

  it('leaves no public reply behind when one is sent while its private group is deleted', async () => {
    const owner = await user('مؤسس السباق');
    const id = await privateGroup(owner.id);
    const root = await post(owner.id, id);

    // The reply is written but not committed when the deletion starts.
    let deletion: Promise<void> | undefined;
    const late = await handle.db.transaction(async (tx) => {
      expect(await access.lockReplyTarget(tx, root, root)).toBe(true);
      const [row] = await tx
        .insert(schema.posts)
        .values({
          authorId: owner.id,
          kind: 'thought',
          attribution: 'original',
          body: 'رد متأخر',
          replyToId: root,
          threadRootId: root,
        })
        .returning({ id: schema.posts.id });
      deletion = groups.deleteGroup(owner.id, id, 'حلقة خاصة');
      await new Promise((resolve) => setTimeout(resolve, 300));
      return row!.id;
    });
    await deletion;
    expect(await posts.getPost(late, null)).toBeNull();

    // Once the group is gone, a reply that passed the earlier checks is refused.
    expect(await handle.db.transaction((tx) => access.lockReplyTarget(tx, root, root))).toBe(false);
  });

  it('hides a notification about a private group’s post from a reader who left', async () => {
    const owner = await user('كاتب');
    const member = await user('مذكور');
    const id = await privateGroup(owner.id);
    await addMember(id, member.id);
    const mentioned = await post(owner.id, id);
    await notifications.notify({
      recipientId: member.id,
      actorId: owner.id,
      kind: 'mention',
      postId: mentioned,
    });
    expect(await kinds(member.id)).toContain('mention');
    await groups.leaveGroup(member.id, id);
    expect(await kinds(member.id)).not.toContain('mention');
    const [stored] = await handle.db
      .select({ id: schema.notifications.id })
      .from(schema.notifications)
      .where(
        and(
          eq(schema.notifications.recipientId, member.id),
          eq(schema.notifications.kind, 'mention'),
        ),
      );
    expect(stored).toBeDefined();
  });
});
