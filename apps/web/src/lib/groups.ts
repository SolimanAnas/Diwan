import 'server-only';
import { randomBytes } from 'node:crypto';
import { schema } from '@workspace/db';
import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { avatarUrlFor } from './avatar';
import { getDb } from './db';
import { keptInGroup } from './group-access';
import {
  assignableGroupRoles,
  canActOnMember,
  canManageGroupInvites,
  canModerateGroup,
  canPinGroupPosts,
  GROUP_ACTIVE_WINDOW_DAYS,
  GROUP_OPENING_NOTICE_HOURS,
  GROUP_PINS_MAX,
  GROUP_MEMBERS_PAGE_SIZE,
  GROUPS_OWNED_MAX,
  GROUPS_PAGE_SIZE,
  groupImageUrl,
  type GroupBan,
  type GroupCard,
  type GroupCategory,
  type GroupDetail,
  type GroupJoinRequest,
  type GroupMember,
  type GroupMemberPreview,
  type GroupRole,
  type GroupSummary,
  type GroupSettings,
  type GroupVisibility,
  type MutedGroup,
  type NewGroup,
} from './group-rules';
import { notify, notifyInTransaction } from './notifications';

const {
  groups,
  groupMembers,
  groupImages,
  groupBans,
  groupPins,
  groupJoinRequests,
  groupInvites,
  groupMutes,
  notifications,
  mutes,
  posts,
  profiles,
  follows,
  blocks,
} = schema;

export class GroupError extends Error {
  constructor(
    public readonly code:
      | 'not_found'
      | 'limit'
      | 'owner_cannot_leave'
      | 'not_member'
      | 'forbidden'
      | 'name_mismatch'
      | 'not_allowed'
      | 'banned'
      | 'pin_limit'
      | 'post_not_in_group'
      | 'private'
      | 'invite_invalid'
      | 'already_member'
      | 'user_not_found'
      | 'cannot_invite'
      | 'opening_needs_notice'
      | 'opening_too_soon',
  ) {
    super(code);
  }
}

export const GROUP_ERROR_MESSAGES: Record<GroupError['code'], string> = {
  not_found: 'لم نجد هذه المجموعة.',
  limit: `يمكنك تأسيس ${GROUPS_OWNED_MAX} مجموعات على الأكثر.`,
  owner_cannot_leave: 'مؤسس المجموعة لا يغادرها.',
  not_member: 'انضم إلى المجموعة أولًا لتنشر فيها.',
  forbidden: 'هذا لمؤسّس المجموعة وحده.',
  name_mismatch: 'اكتب اسم المجموعة كما هو لتأكيد الحذف.',
  not_allowed: 'لا تملك هذه الصلاحية في المجموعة.',
  banned: 'لا يمكنك الانضمام إلى هذه المجموعة.',
  pin_limit: `يُثبَّت ${GROUP_PINS_MAX} منشورات على الأكثر. ألغِ تثبيت واحد أولًا.`,
  post_not_in_group: 'هذا المنشور ليس في المجموعة.',
  private: 'هذه مجموعة خاصة. اطلب الانضمام، أو ادخل بدعوة من مشرفيها.',
  invite_invalid: 'رابط الدعوة هذا لم يعد يعمل. اطلب رابطًا جديدًا ممن أرسله.',
  already_member: 'هذا القارئ عضو في المجموعة.',
  user_not_found: 'لم نجد قارئًا بهذا المعرّف.',
  cannot_invite: 'لا يمكن دعوة هذا القارئ إلى المجموعة.',
  opening_needs_notice: 'أعلن فتح المجموعة لأعضائها أولًا.',
  opening_too_soon: 'لم تنتهِ مهلة الأعضاء بعد. جرّب بعد مرور يوم على الإعلان.',
};

/** The columns every group listing needs. */
const groupColumns = {
  id: groups.id,
  name: groups.name,
  description: groups.description,
  category: groups.category,
  iconUpdatedAt: groups.iconUpdatedAt,
  visibility: groups.visibility,
};

/** Found a group; the founder is its first member. */
export async function createGroup(
  userId: string,
  input: Omit<NewGroup, 'category'> & { category?: GroupCategory | null },
): Promise<string> {
  return getDb().transaction(async (tx) => {
    const [owned] = await tx
      .select({ n: count() })
      .from(groupMembers)
      .where(and(eq(groupMembers.userId, userId), eq(groupMembers.role, 'owner')));
    if ((owned?.n ?? 0) >= GROUPS_OWNED_MAX) throw new GroupError('limit');
    const [group] = await tx
      .insert(groups)
      .values({
        name: input.name,
        description: input.description,
        category: input.category ?? null,
        createdBy: userId,
      })
      .returning({ id: groups.id });
    await tx.insert(groupMembers).values({ groupId: group!.id, userId, role: 'owner' });
    return group!.id;
  });
}

async function exists(groupId: string): Promise<boolean> {
  const [row] = await getDb().select({ id: groups.id }).from(groups).where(eq(groups.id, groupId));
  return Boolean(row);
}

async function isBanned(groupId: string, userId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ userId: groupBans.userId })
    .from(groupBans)
    .where(and(eq(groupBans.groupId, groupId), eq(groupBans.userId, userId)));
  return Boolean(row);
}

/** A group's visibility and invite code, or a GroupError when it is gone. */
async function accessOf(groupId: string): Promise<{
  visibility: GroupVisibility;
  inviteCode: string | null;
}> {
  const [row] = await getDb()
    .select({ visibility: groups.visibility, inviteCode: groups.inviteCode })
    .from(groups)
    .where(eq(groups.id, groupId));
  if (!row) throw new GroupError('not_found');
  return row;
}

async function isInvited(groupId: string, userId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ userId: groupInvites.userId })
    .from(groupInvites)
    .where(and(eq(groupInvites.groupId, groupId), eq(groupInvites.userId, userId)));
  return Boolean(row);
}

/** Make `userId` a member, clearing any invite or request they had. */
async function admit(groupId: string, userId: string): Promise<void> {
  await getDb().transaction(async (tx) => {
    await tx.insert(groupMembers).values({ groupId, userId }).onConflictDoNothing();
    await tx
      .delete(groupInvites)
      .where(and(eq(groupInvites.groupId, groupId), eq(groupInvites.userId, userId)));
    await tx
      .delete(groupJoinRequests)
      .where(and(eq(groupJoinRequests.groupId, groupId), eq(groupJoinRequests.userId, userId)));
  });
}

/**
 * Join a group. Anyone joins an open group; a private one takes an invite to this reader or
 * the group's current invite code. Joining twice is harmless; a banned reader cannot join.
 */
export async function joinGroup(
  userId: string,
  groupId: string,
  { code = null }: { code?: string | null } = {},
): Promise<void> {
  const access = await accessOf(groupId);
  if (await isBanned(groupId, userId)) throw new GroupError('banned');
  if (access.visibility === 'private' && (await groupRole(groupId, userId)) === null) {
    const byCode = Boolean(code) && code === access.inviteCode;
    if (code && !byCode && !(await isInvited(groupId, userId))) {
      throw new GroupError('invite_invalid');
    }
    if (!byCode && !(await isInvited(groupId, userId))) throw new GroupError('private');
  }
  await admit(groupId, userId);
}

/** Whether `code` is the group's live invite code. */
export async function inviteCodeWorks(groupId: string, code: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: groups.id })
    .from(groups)
    .where(and(eq(groups.id, groupId), eq(groups.inviteCode, code)));
  return Boolean(row);
}

/** Everyone who helps run a group: who hears of join requests. */
async function managerIds(groupId: string): Promise<string[]> {
  const rows = await getDb()
    .select({ userId: groupMembers.userId })
    .from(groupMembers)
    .where(
      and(
        eq(groupMembers.groupId, groupId),
        inArray(groupMembers.role, ['owner', 'admin', 'moderator']),
      ),
    );
  return rows.map((row) => row.userId);
}

/**
 * Ask to join a private group. A reader who was already invited joins straight away; the
 * group's managers hear of a new request.
 */
export async function requestToJoin(
  userId: string,
  groupId: string,
): Promise<'requested' | 'joined'> {
  const access = await accessOf(groupId);
  if (await isBanned(groupId, userId)) throw new GroupError('banned');
  if ((await groupRole(groupId, userId)) !== null) return 'joined';
  if (access.visibility === 'open' || (await isInvited(groupId, userId))) {
    await admit(groupId, userId);
    return 'joined';
  }
  const inserted = await getDb()
    .insert(groupJoinRequests)
    .values({ groupId, userId })
    .onConflictDoNothing()
    .returning({ userId: groupJoinRequests.userId });
  if (inserted.length > 0) {
    const managers = await managerIds(groupId);
    await notify(
      ...managers.map((recipientId) => ({
        recipientId,
        actorId: userId,
        kind: 'group_request' as const,
        groupId,
        groupKey: `group_request:${groupId}`,
      })),
    );
  }
  return 'requested';
}

/** Withdraw one's own request to join. */
export async function cancelJoinRequest(userId: string, groupId: string): Promise<void> {
  await getDb()
    .delete(groupJoinRequests)
    .where(and(eq(groupJoinRequests.groupId, groupId), eq(groupJoinRequests.userId, userId)));
}

/** Readers waiting to join, the oldest request first. */
export async function listJoinRequests(groupId: string): Promise<GroupJoinRequest[]> {
  const rows = await getDb()
    .select({
      userId: profiles.userId,
      handle: profiles.handle,
      displayName: profiles.displayName,
      avatarUpdatedAt: profiles.avatarUpdatedAt,
      requestedAt: groupJoinRequests.createdAt,
    })
    .from(groupJoinRequests)
    .innerJoin(profiles, eq(profiles.userId, groupJoinRequests.userId))
    .where(eq(groupJoinRequests.groupId, groupId))
    .orderBy(groupJoinRequests.createdAt)
    .limit(200);
  return rows.map(({ avatarUpdatedAt, ...row }) => ({
    ...row,
    avatarUrl: avatarUrlFor(row.userId, avatarUpdatedAt),
  }));
}

/** A manager accepts or declines a request to join. Accepting tells the reader. */
export async function answerJoinRequest(
  actorId: string,
  groupId: string,
  targetId: string,
  approve: boolean,
): Promise<void> {
  await requireModerator(groupId, actorId);
  const removed = await getDb()
    .delete(groupJoinRequests)
    .where(and(eq(groupJoinRequests.groupId, groupId), eq(groupJoinRequests.userId, targetId)))
    .returning({ userId: groupJoinRequests.userId });
  if (!approve || removed.length === 0 || (await isBanned(groupId, targetId))) return;
  await admit(groupId, targetId);
  await notify({ recipientId: targetId, actorId, kind: 'group_approved', groupId });
}

/**
 * A manager invites a reader by their handle. A reader who had asked to join is let in
 * at once; anyone else gets an invite to accept.
 */
export async function inviteToGroup(
  actorId: string,
  groupId: string,
  rawHandle: string,
): Promise<'invited' | 'joined'> {
  await requireModerator(groupId, actorId);
  const handle = rawHandle.trim().replace(/^@/u, '').toLowerCase();
  const [target] = handle
    ? await getDb()
        .select({ userId: profiles.userId })
        .from(profiles)
        .where(eq(profiles.handle, handle))
        .limit(1)
    : [];
  if (!target) throw new GroupError('user_not_found');
  const targetId = target.userId;
  if ((await groupRole(groupId, targetId)) !== null) throw new GroupError('already_member');
  const [blocked] = await getDb()
    .select({ id: blocks.blockerId })
    .from(blocks)
    .where(
      sql`(${blocks.blockerId} = ${actorId} AND ${blocks.blockedId} = ${targetId})
        OR (${blocks.blockerId} = ${targetId} AND ${blocks.blockedId} = ${actorId})`,
    )
    .limit(1);
  if (blocked || (await isBanned(groupId, targetId))) throw new GroupError('cannot_invite');
  const [request] = await getDb()
    .select({ userId: groupJoinRequests.userId })
    .from(groupJoinRequests)
    .where(and(eq(groupJoinRequests.groupId, groupId), eq(groupJoinRequests.userId, targetId)));
  if (request) {
    await admit(groupId, targetId);
    await notify({ recipientId: targetId, actorId, kind: 'group_approved', groupId });
    return 'joined';
  }
  const inserted = await getDb()
    .insert(groupInvites)
    .values({ groupId, userId: targetId, invitedBy: actorId })
    .onConflictDoNothing()
    .returning({ userId: groupInvites.userId });
  if (inserted.length > 0) {
    await notify({
      recipientId: targetId,
      actorId,
      kind: 'group_invite',
      groupId,
      groupKey: `group_invite:${groupId}`,
    });
  }
  return 'invited';
}

/** Turn down an invite. */
export async function declineInvite(userId: string, groupId: string): Promise<void> {
  await getDb()
    .delete(groupInvites)
    .where(and(eq(groupInvites.groupId, groupId), eq(groupInvites.userId, userId)));
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

function newInviteCode(): string {
  return [...randomBytes(12)].map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('');
}

/** The group's invite code, for its founder and admins; null when there is none. */
export async function groupInviteCode(groupId: string, viewerId: string): Promise<string | null> {
  if (!canManageGroupInvites(await groupRole(groupId, viewerId))) return null;
  return (await accessOf(groupId)).inviteCode;
}

/**
 * The founder or an admin makes a new invite link (the old one stops working) or switches
 * it off. Returns the new code, or null.
 */
export async function setGroupInviteLink(
  actorId: string,
  groupId: string,
  on: boolean,
): Promise<string | null> {
  await accessOf(groupId);
  if (!canManageGroupInvites(await groupRole(groupId, actorId)))
    throw new GroupError('not_allowed');
  const code = on ? newInviteCode() : null;
  await getDb().update(groups).set({ inviteCode: code }).where(eq(groups.id, groupId));
  return code;
}

export async function leaveGroup(userId: string, groupId: string): Promise<void> {
  const [row] = await getDb()
    .select({ role: groupMembers.role })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
  if (!row) return;
  if (row.role === 'owner') throw new GroupError('owner_cannot_leave');
  await getDb()
    .delete(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
}

/**
 * Turn a member's alerts for new posts on or off. Turning them on also unmutes the group:
 * a reader who wants every post wants to see them in the مجلس too.
 */
export async function setGroupPostAlerts(
  userId: string,
  groupId: string,
  on: boolean,
): Promise<void> {
  await getDb().transaction(async (tx) => {
    const updated = await tx
      .update(groupMembers)
      .set({ notifyPosts: on })
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)))
      .returning({ userId: groupMembers.userId });
    if (updated.length === 0) throw new GroupError('not_member');
    if (on) {
      await tx
        .delete(groupMutes)
        .where(and(eq(groupMutes.userId, userId), eq(groupMutes.groupId, groupId)));
    }
  });
}

/**
 * Mute or unmute a group: a muted group's posts stay out of the reader's مجلس tabs, though
 * its own page still shows them. Muting also stops alerts for its new posts.
 */
export async function setGroupMuted(userId: string, groupId: string, on: boolean): Promise<void> {
  if (!(await exists(groupId))) throw new GroupError('not_found');
  await getDb().transaction(async (tx) => {
    if (on) {
      await tx.insert(groupMutes).values({ userId, groupId }).onConflictDoNothing();
      await tx
        .update(groupMembers)
        .set({ notifyPosts: false })
        .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
    } else {
      await tx
        .delete(groupMutes)
        .where(and(eq(groupMutes.userId, userId), eq(groupMutes.groupId, groupId)));
    }
  });
}

/** The groups a reader muted, the latest first. */
export async function listMutedGroups(userId: string): Promise<MutedGroup[]> {
  const rows = await getDb()
    .select({ id: groups.id, name: groups.name, iconUpdatedAt: groups.iconUpdatedAt })
    .from(groupMutes)
    .innerJoin(groups, eq(groups.id, groupMutes.groupId))
    .where(eq(groupMutes.userId, userId))
    .orderBy(desc(groupMutes.createdAt));
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    iconUrl: groupImageUrl(row.id, 'icon', row.iconUpdatedAt),
  }));
}

/**
 * Tell the members who turned on alerts about a new post in their group. While a member's
 * alert for the group is unread it is refreshed (newest post and author, one more in the
 * count) rather than repeated. Members who block or muted the author, or whom the author
 * blocked, are skipped. Best effort: a failure never fails the post.
 */
export async function notifyGroupPost(
  groupId: string,
  postId: string,
  authorId: string,
): Promise<void> {
  const key = `group_post:${groupId}`;
  try {
    await getDb().execute(sql`
      INSERT INTO ${notifications} (recipient_id, actor_id, kind, post_id, group_id, data, group_key)
      SELECT gm.user_id, ${authorId}, 'group_post', ${postId}::uuid, ${groupId}::uuid,
        '{"count":1}'::jsonb, ${key}
      FROM ${groupMembers} AS gm
      WHERE gm.group_id = ${groupId} AND gm.notify_posts AND gm.user_id <> ${authorId}
        AND NOT EXISTS (SELECT 1 FROM ${blocks} AS b
          WHERE (b.blocker_id = gm.user_id AND b.blocked_id = ${authorId})
             OR (b.blocker_id = ${authorId} AND b.blocked_id = gm.user_id))
        AND NOT EXISTS (SELECT 1 FROM ${mutes} AS m
          WHERE m.muter_id = gm.user_id AND m.muted_id = ${authorId})
      ON CONFLICT (recipient_id, group_key) WHERE read_at IS NULL AND group_key IS NOT NULL
      DO UPDATE SET actor_id = EXCLUDED.actor_id, post_id = EXCLUDED.post_id,
        data = jsonb_build_object('count',
          COALESCE((${notifications}.data->>'count')::int, 1) + 1),
        created_at = now()
    `);
  } catch (error) {
    console.error('group post alerts failed', error);
  }
}

/** The viewer's role in a group, or null. */
export async function groupRole(groupId: string, userId: string | null): Promise<GroupRole | null> {
  if (!userId) return null;
  const [row] = await getDb()
    .select({ role: groupMembers.role })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
  return row?.role ?? null;
}

/** Throws unless `userId` founded the group. */
async function requireOwner(groupId: string, userId: string): Promise<void> {
  if (!(await exists(groupId))) throw new GroupError('not_found');
  if ((await groupRole(groupId, userId)) !== 'owner') throw new GroupError('forbidden');
}

/** Throws unless `userId` helps run the group (founder, admin or moderator); returns their role. */
async function requireModerator(groupId: string, userId: string): Promise<GroupRole> {
  if (!(await exists(groupId))) throw new GroupError('not_found');
  const role = await groupRole(groupId, userId);
  if (!canModerateGroup(role)) throw new GroupError('not_allowed');
  return role!;
}

/** The founder makes a member an admin or moderator (or back); an admin does so for moderators. */
export async function setMemberRole(
  actorId: string,
  groupId: string,
  targetId: string,
  role: GroupRole,
): Promise<void> {
  const actor = await requireModerator(groupId, actorId);
  const target = await groupRole(groupId, targetId);
  if (!target) throw new GroupError('not_member');
  if (!assignableGroupRoles(actor, target).includes(role)) throw new GroupError('not_allowed');
  await getDb()
    .update(groupMembers)
    .set({ role })
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, targetId)));
}

/**
 * Take someone out of the group; with `ban`, they cannot join again until the ban is lifted.
 * Only someone who outranks them may; the founder is never removed. Their posts stay.
 */
export async function removeMember(
  actorId: string,
  groupId: string,
  targetId: string,
  { ban = false }: { ban?: boolean } = {},
): Promise<void> {
  const actor = await requireModerator(groupId, actorId);
  const target = await groupRole(groupId, targetId);
  if (target && !canActOnMember(actor, target)) throw new GroupError('not_allowed');
  if (!target && !ban) return;
  if (targetId === actorId) throw new GroupError('not_allowed');
  await getDb().transaction(async (tx) => {
    await tx
      .delete(groupMembers)
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, targetId)));
    if (ban) {
      await tx
        .insert(groupBans)
        .values({ groupId, userId: targetId, bannedBy: actorId })
        .onConflictDoNothing();
      await tx
        .delete(groupJoinRequests)
        .where(and(eq(groupJoinRequests.groupId, groupId), eq(groupJoinRequests.userId, targetId)));
      await tx
        .delete(groupInvites)
        .where(and(eq(groupInvites.groupId, groupId), eq(groupInvites.userId, targetId)));
    }
  });
}

/** Lift a ban: the reader may join again. */
export async function unbanMember(actorId: string, groupId: string, targetId: string) {
  await requireModerator(groupId, actorId);
  await getDb()
    .delete(groupBans)
    .where(and(eq(groupBans.groupId, groupId), eq(groupBans.userId, targetId)));
}

/** The readers banned from a group, the most recent first. */
export async function listGroupBans(groupId: string): Promise<GroupBan[]> {
  const rows = await getDb()
    .select({
      userId: profiles.userId,
      handle: profiles.handle,
      displayName: profiles.displayName,
      avatarUpdatedAt: profiles.avatarUpdatedAt,
      bannedAt: groupBans.createdAt,
    })
    .from(groupBans)
    .innerJoin(profiles, eq(profiles.userId, groupBans.userId))
    .where(eq(groupBans.groupId, groupId))
    .orderBy(desc(groupBans.createdAt))
    .limit(200);
  return rows.map(({ avatarUpdatedAt, ...row }) => ({
    ...row,
    avatarUrl: avatarUrlFor(row.userId, avatarUpdatedAt),
  }));
}

/** A top-level post published into this group, or a GroupError. */
async function requireGroupPost(groupId: string, postId: string): Promise<void> {
  const [row] = await getDb()
    .select({ groupId: posts.groupId, replyToId: posts.replyToId, deletedAt: posts.deletedAt })
    .from(posts)
    .where(eq(posts.id, postId));
  if (!row || row.groupId !== groupId || row.replyToId || row.deletedAt) {
    throw new GroupError('post_not_in_group');
  }
}

/** The founder or an admin pins a post to the top of the group, or unpins it. */
export async function setGroupPin(
  actorId: string,
  groupId: string,
  postId: string,
  pinned: boolean,
): Promise<void> {
  if (!(await exists(groupId))) throw new GroupError('not_found');
  if (!canPinGroupPosts(await groupRole(groupId, actorId))) throw new GroupError('not_allowed');
  if (!pinned) {
    await getDb()
      .delete(groupPins)
      .where(and(eq(groupPins.groupId, groupId), eq(groupPins.postId, postId)));
    return;
  }
  await requireGroupPost(groupId, postId);
  await getDb().transaction(async (tx) => {
    // Serialise pins per group so two admins cannot pass the limit together.
    await tx.execute(sql`SELECT 1 FROM ${groups} WHERE ${groups.id} = ${groupId} FOR UPDATE`);
    const current = await tx
      .select({ postId: groupPins.postId })
      .from(groupPins)
      .where(eq(groupPins.groupId, groupId));
    if (current.some((pin) => pin.postId === postId)) return;
    if (current.length >= GROUP_PINS_MAX) throw new GroupError('pin_limit');
    await tx.insert(groupPins).values({ groupId, postId, pinnedBy: actorId });
  });
}

/** The posts pinned in a group, the most recently pinned first. */
export async function groupPinnedIds(groupId: string): Promise<string[]> {
  const rows = await getDb()
    .select({ postId: groupPins.postId })
    .from(groupPins)
    .where(eq(groupPins.groupId, groupId))
    .orderBy(desc(groupPins.pinnedAt))
    .limit(GROUP_PINS_MAX);
  return rows.map((row) => row.postId);
}

/**
 * A moderator takes a post out of the group. From an open group it stays in the majlis under
 * its author's name, without the group's. A post written while the group was private was for
 * members only, so it is deleted rather than made public.
 */
export async function takePostOutOfGroup(
  actorId: string,
  groupId: string,
  postId: string,
): Promise<void> {
  await requireModerator(groupId, actorId);
  await requireGroupPost(groupId, postId);
  await getDb().transaction(async (tx) => {
    // Locked, so the group cannot open or close between this check and the change.
    await tx.select({ id: groups.id }).from(groups).where(eq(groups.id, groupId)).for('share');
    const here = and(eq(posts.id, postId), eq(posts.groupId, groupId));
    const [post] = await tx.select({ kept: keptInGroup }).from(posts).where(here).for('update');
    if (!post) return;
    await tx
      .delete(groupPins)
      .where(and(eq(groupPins.groupId, groupId), eq(groupPins.postId, postId)));
    await tx
      .update(posts)
      .set(post.kept ? { deletedAt: new Date() } : { groupId: null })
      .where(here);
  });
}

/**
 * The founder changes the group's name, description, category, rules, or makes it private.
 * Opening a private group takes a day's notice instead: see announceOpening.
 */
export async function updateGroup(
  userId: string,
  groupId: string,
  input: GroupSettings,
): Promise<void> {
  await requireOwner(groupId, userId);
  await getDb().transaction(async (tx) => {
    const [row] = await tx
      .select({ visibility: groups.visibility })
      .from(groups)
      .where(eq(groups.id, groupId))
      .for('update');
    if (!row) throw new GroupError('not_found');
    if (row.visibility === 'private' && input.visibility === 'open') {
      throw new GroupError('opening_needs_notice');
    }
    await tx
      .update(groups)
      .set({
        name: input.name,
        description: input.description,
        category: input.category,
        rules: input.rules,
        visibility: input.visibility,
        updatedAt: new Date(),
      })
      .where(eq(groups.id, groupId));
  });
}

const openingKey = (groupId: string) => `group_opening:${groupId}`;

/**
 * The founder announces that a private group will open to everyone. Every member is told, and
 * has a day to object or leave before it can happen. Announcing twice keeps the first time.
 */
export async function announceOpening(userId: string, groupId: string): Promise<void> {
  await requireOwner(groupId, userId);
  await getDb().transaction(async (tx) => {
    const [announced] = await tx
      .update(groups)
      .set({ openingAnnouncedAt: sql`now()` })
      .where(
        and(
          eq(groups.id, groupId),
          eq(groups.visibility, 'private'),
          isNull(groups.openingAnnouncedAt),
        ),
      )
      .returning({ id: groups.id });
    if (!announced) return;
    const members = await tx
      .select({ userId: groupMembers.userId })
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, groupId), ne(groupMembers.userId, userId)));
    // In the same transaction: the day never starts without the members being told. From nobody
    // in particular, so a member who blocked the founder still hears of it.
    await notifyInTransaction(
      tx,
      members.map((member) => ({
        recipientId: member.userId,
        actorId: null,
        kind: 'group_opening' as const,
        groupId,
        groupKey: openingKey(groupId),
      })),
    );
  });
}

/** The founder takes the announcement back; notices nobody has read yet go with it. */
export async function cancelOpening(userId: string, groupId: string): Promise<void> {
  await requireOwner(groupId, userId);
  await getDb().transaction(async (tx) => {
    await tx.update(groups).set({ openingAnnouncedAt: null }).where(eq(groups.id, groupId));
    await tx
      .delete(notifications)
      .where(and(eq(notifications.groupKey, openingKey(groupId)), isNull(notifications.readAt)));
  });
}

/**
 * The founder opens a private group, a day or more after announcing it. What was posted until
 * now stays with its authors and today's members; everyone who had asked to join is let in.
 */
export async function completeOpening(userId: string, groupId: string): Promise<void> {
  await requireOwner(groupId, userId);
  const admitted = await getDb().transaction(async (tx) => {
    // Waits for posts being published into the group, so none of them is missed below.
    const [row] = await tx
      .select({
        visibility: groups.visibility,
        announced: sql<boolean>`${groups.openingAnnouncedAt} IS NOT NULL`,
        due: sql<boolean>`${groups.openingAnnouncedAt} <= now() - make_interval(hours => ${GROUP_OPENING_NOTICE_HOURS})`,
      })
      .from(groups)
      .where(eq(groups.id, groupId))
      .for('update');
    if (!row) throw new GroupError('not_found');
    if (row.visibility === 'open') return [];
    if (!row.announced) throw new GroupError('opening_needs_notice');
    if (!row.due) throw new GroupError('opening_too_soon');
    // Taken after the lock: a member let in while this waited joined before it.
    const [clock] = await tx.execute<{ at: string }>(sql`SELECT clock_timestamp()::text AS at`);
    await tx
      .update(posts)
      .set({ membersOnlyUntil: sql`${clock!.at}::timestamptz` })
      .where(and(eq(posts.groupId, groupId), isNull(posts.membersOnlyUntil)));
    await tx
      .update(groups)
      .set({ visibility: 'open', openingAnnouncedAt: null, updatedAt: new Date() })
      .where(eq(groups.id, groupId));
    const requests = await tx
      .delete(groupJoinRequests)
      .where(eq(groupJoinRequests.groupId, groupId))
      .returning({ userId: groupJoinRequests.userId });
    await tx.delete(groupInvites).where(eq(groupInvites.groupId, groupId));
    if (requests.length > 0) {
      await tx
        .insert(groupMembers)
        .values(
          requests.map((request) => ({
            groupId,
            userId: request.userId,
            joinedAt: sql`${clock!.at}::timestamptz`,
          })),
        )
        .onConflictDoNothing();
    }
    return requests.map((request) => request.userId);
  });
  await notify(
    ...admitted.map((recipientId) => ({
      recipientId,
      actorId: userId,
      kind: 'group_approved' as const,
      groupId,
    })),
  );
}

/**
 * The founder deletes the group. Its members and pictures go with it. An open group's posts
 * stay in the majlis without the group's name. Posts written while the group was private were
 * for its members only, so they and every reply to them are deleted rather than made public.
 * `confirmName` must match the name exactly.
 */
export async function deleteGroup(
  userId: string,
  groupId: string,
  confirmName: string,
): Promise<void> {
  await requireOwner(groupId, userId);
  await getDb().transaction(async (tx) => {
    // Locked, so nothing is published into it and its visibility holds until it is gone.
    const [row] = await tx
      .select({ name: groups.name, visibility: groups.visibility })
      .from(groups)
      .where(eq(groups.id, groupId))
      .for('update');
    if (!row) throw new GroupError('not_found');
    if (confirmName.trim().replace(/\s+/gu, ' ') !== row.name) {
      throw new GroupError('name_mismatch');
    }
    const kept = and(
      eq(posts.groupId, groupId),
      row.visibility === 'private' ? undefined : isNotNull(posts.membersOnlyUntil),
    );
    // Every first post, already deleted ones too: replies under them outlive them. The lock
    // waits for replies being saved (see lockReplyTarget), so the update below finds them.
    await tx.select({ id: posts.id }).from(posts).where(kept).orderBy(posts.id).for('update');
    const roots = tx.select({ id: posts.id }).from(posts).where(kept);
    await tx
      .update(posts)
      .set({ deletedAt: new Date() })
      .where(and(isNull(posts.deletedAt), or(kept, inArray(posts.threadRootId, roots))));
    await tx.delete(groups).where(eq(groups.id, groupId));
  });
}

/** The founder sets the group's cover or icon. Returns the picture's new address. */
export async function setGroupImage(
  userId: string,
  groupId: string,
  kind: 'cover' | 'icon',
  image: { mimeType: string; data: Buffer },
): Promise<string> {
  await requireOwner(groupId, userId);
  const now = new Date();
  await getDb().transaction(async (tx) => {
    await tx
      .insert(groupImages)
      .values({ groupId, kind, mimeType: image.mimeType, data: image.data, updatedAt: now })
      .onConflictDoUpdate({
        target: [groupImages.groupId, groupImages.kind],
        set: { mimeType: image.mimeType, data: image.data, updatedAt: now },
      });
    await tx
      .update(groups)
      .set(kind === 'cover' ? { coverUpdatedAt: now } : { iconUpdatedAt: now })
      .where(eq(groups.id, groupId));
  });
  return groupImageUrl(groupId, kind, now)!;
}

/** The founder removes the group's cover or icon; the patterned band or lettered mark return. */
export async function removeGroupImage(
  userId: string,
  groupId: string,
  kind: 'cover' | 'icon',
): Promise<void> {
  await requireOwner(groupId, userId);
  await getDb().transaction(async (tx) => {
    await tx
      .delete(groupImages)
      .where(and(eq(groupImages.groupId, groupId), eq(groupImages.kind, kind)));
    await tx
      .update(groups)
      .set(kind === 'cover' ? { coverUpdatedAt: null } : { iconUpdatedAt: null })
      .where(eq(groups.id, groupId));
  });
}

/** A group's picture for the image route, or null. */
export async function getGroupImage(groupId: string, kind: 'cover' | 'icon') {
  const [row] = await getDb()
    .select({ mimeType: groupImages.mimeType, data: groupImages.data })
    .from(groupImages)
    .where(and(eq(groupImages.groupId, groupId), eq(groupImages.kind, kind)))
    .limit(1);
  return row ?? null;
}

type GroupRow = {
  id: string;
  name: string;
  description: string | null;
  category: GroupCategory | null;
  iconUpdatedAt: Date | null;
  visibility: GroupVisibility;
};

function summaries(
  rows: GroupRow[],
  counts: Map<string, number>,
  roles: Map<string, GroupRole>,
): GroupSummary[] {
  return rows.map(({ iconUpdatedAt, ...row }) => ({
    ...row,
    iconUrl: groupImageUrl(row.id, 'icon', iconUpdatedAt),
    memberCount: counts.get(row.id) ?? 0,
    role: roles.get(row.id) ?? null,
  }));
}

async function enrich(rows: GroupRow[], viewerId: string | null): Promise<GroupSummary[]> {
  if (rows.length === 0) return [];
  const db = getDb();
  const ids = rows.map((row) => row.id);
  const [counts, mine] = await Promise.all([
    db
      .select({ groupId: groupMembers.groupId, n: count() })
      .from(groupMembers)
      .where(inArray(groupMembers.groupId, ids))
      .groupBy(groupMembers.groupId),
    viewerId
      ? db
          .select({ groupId: groupMembers.groupId, role: groupMembers.role })
          .from(groupMembers)
          .where(and(eq(groupMembers.userId, viewerId), inArray(groupMembers.groupId, ids)))
      : Promise.resolve([]),
  ]);
  return summaries(
    rows,
    new Map(counts.map((c) => [c.groupId, c.n])),
    new Map(mine.map((m) => [m.groupId, m.role])),
  );
}

export async function getGroup(id: string, viewerId: string | null): Promise<GroupSummary | null> {
  const [row] = await getDb().select(groupColumns).from(groups).where(eq(groups.id, id));
  if (!row) return null;
  return (await enrich([row], viewerId))[0] ?? null;
}

function idList(ids: string[]): SQL {
  return sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
}

/** A top-level post that anyone may count: not a reply, not removed, not held back. */
const countable = sql`p.reply_to_id IS NULL AND p.deleted_at IS NULL AND p.moderation_state = 'visible'`;

/** Up to `per` members of each group, those with a picture first, then the newest. */
async function previewMembers(
  ids: string[],
  per: number,
): Promise<Map<string, GroupMemberPreview[]>> {
  const rows = await getDb().execute<{
    group_id: string;
    user_id: string;
    handle: string;
    display_name: string;
    avatar_updated_at: Date | string | null;
  }>(sql`
    SELECT group_id, user_id, handle, display_name, avatar_updated_at FROM (
      SELECT gm.group_id, pr.user_id, pr.handle, pr.display_name, pr.avatar_updated_at,
        row_number() OVER (
          PARTITION BY gm.group_id
          ORDER BY (pr.avatar_updated_at IS NULL), gm.joined_at DESC
        ) AS rn
      FROM ${groupMembers} AS gm
      JOIN ${profiles} AS pr ON pr.user_id = gm.user_id
      WHERE gm.group_id IN (${idList(ids)})
    ) AS ranked
    WHERE rn <= ${per}
    ORDER BY group_id, rn
  `);
  const byGroup = new Map<string, GroupMemberPreview[]>();
  for (const row of rows) {
    const list = byGroup.get(row.group_id) ?? [];
    list.push({
      userId: row.user_id,
      handle: row.handle,
      displayName: row.display_name,
      avatarUrl: avatarUrlFor(row.user_id, row.avatar_updated_at),
    });
    byGroup.set(row.group_id, list);
  }
  return byGroup;
}

/** Top-level posts in each group over the last month. */
async function recentPostCounts(ids: string[]): Promise<Map<string, number>> {
  const rows = await getDb().execute<{ group_id: string; n: number | string }>(sql`
    SELECT p.group_id, count(*) AS n FROM ${posts} AS p
    WHERE p.group_id IN (${idList(ids)}) AND ${countable}
      AND p.created_at > now() - make_interval(days => ${GROUP_ACTIVE_WINDOW_DAYS})
    GROUP BY p.group_id
  `);
  return new Map(rows.map((row) => [row.group_id, Number(row.n)]));
}

async function cards(rows: GroupRow[], viewerId: string | null): Promise<GroupCard[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const [base, recent, previews] = await Promise.all([
    enrich(rows, viewerId),
    recentPostCounts(ids),
    previewMembers(ids, 3),
  ]);
  return base.map((group) => ({
    ...group,
    recentPosts: recent.get(group.id) ?? 0,
    // Who is in a private group is for its members to see.
    previewMembers:
      group.visibility === 'private' && group.role === null ? [] : (previews.get(group.id) ?? []),
  }));
}

/** Escape LIKE wildcards so a search for «100%» means the characters. */
function likePattern(query: string): string {
  return `%${query.replace(/[\\%_]/gu, (c) => `\\${c}`)}%`;
}

/**
 * The directory: the groups where people are talking first, then the largest.
 * `query` narrows it to names and descriptions containing the words.
 */
export async function listGroups(
  viewerId: string | null,
  {
    query = '',
    category = null,
    limit = GROUPS_PAGE_SIZE,
  }: { query?: string; category?: GroupCategory | null; limit?: number } = {},
): Promise<GroupCard[]> {
  const words = query.trim().split(/\s+/u).filter(Boolean).slice(0, 5);
  const filter = and(
    ...words.map(
      (word) =>
        sql`(${groups.name} ILIKE ${likePattern(word)} OR coalesce(${groups.description}, '') ILIKE ${likePattern(word)})`,
    ),
    category ? eq(groups.category, category) : undefined,
  );
  const members = sql<number>`(SELECT count(*) FROM ${groupMembers} WHERE ${groupMembers.groupId} = ${groups.id})`;
  const recent = sql<number>`(SELECT count(*) FROM ${posts} AS p WHERE p.group_id = ${groups.id} AND ${countable}
    AND p.created_at > now() - make_interval(days => ${GROUP_ACTIVE_WINDOW_DAYS}))`;
  const rows = await getDb()
    .select(groupColumns)
    .from(groups)
    .where(filter)
    .orderBy(desc(recent), desc(members), desc(groups.createdAt))
    .limit(limit);
  return cards(rows, viewerId);
}

/** The groups a reader belongs to, the most recently joined first. */
export async function myGroups(userId: string): Promise<GroupCard[]> {
  const rows = await getDb()
    .select(groupColumns)
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .where(eq(groupMembers.userId, userId))
    .orderBy(desc(groupMembers.joinedAt));
  return cards(rows, userId);
}

/** A group's page: its card, when it began, how much has been posted, and who founded it. */
export async function getGroupDetail(
  id: string,
  viewerId: string | null,
): Promise<GroupDetail | null> {
  const [row] = await getDb()
    .select({
      ...groupColumns,
      createdAt: groups.createdAt,
      coverUpdatedAt: groups.coverUpdatedAt,
      rules: groups.rules,
      openingAnnouncedAt: groups.openingAnnouncedAt,
    })
    .from(groups)
    .where(eq(groups.id, id));
  if (!row) return null;
  const [[card], totals, founders] = await Promise.all([
    cards(
      [
        {
          id: row.id,
          name: row.name,
          description: row.description,
          category: row.category,
          iconUpdatedAt: row.iconUpdatedAt,
          visibility: row.visibility,
        },
      ],
      viewerId,
    ),
    getDb().execute<{ n: number | string }>(
      sql`SELECT count(*) AS n FROM ${posts} AS p WHERE p.group_id = ${id} AND ${countable}`,
    ),
    getDb()
      .select({
        userId: profiles.userId,
        handle: profiles.handle,
        displayName: profiles.displayName,
        avatarUpdatedAt: profiles.avatarUpdatedAt,
      })
      .from(groupMembers)
      .innerJoin(profiles, eq(profiles.userId, groupMembers.userId))
      .where(and(eq(groupMembers.groupId, id), eq(groupMembers.role, 'owner')))
      .limit(1),
  ]);
  if (!card) return null;
  const founder = founders[0];
  const [requested, invited] =
    viewerId && card.role === null && card.visibility === 'private'
      ? await Promise.all([
          getDb()
            .select({ userId: groupJoinRequests.userId })
            .from(groupJoinRequests)
            .where(and(eq(groupJoinRequests.groupId, id), eq(groupJoinRequests.userId, viewerId))),
          getDb()
            .select({ userId: groupInvites.userId })
            .from(groupInvites)
            .where(and(eq(groupInvites.groupId, id), eq(groupInvites.userId, viewerId))),
        ])
      : [[], []];
  const [alerts, muted] = viewerId
    ? await Promise.all([
        card.role === null
          ? Promise.resolve([])
          : getDb()
              .select({ on: groupMembers.notifyPosts })
              .from(groupMembers)
              .where(and(eq(groupMembers.groupId, id), eq(groupMembers.userId, viewerId))),
        getDb()
          .select({ userId: groupMutes.userId })
          .from(groupMutes)
          .where(and(eq(groupMutes.groupId, id), eq(groupMutes.userId, viewerId))),
      ])
    : [[], []];
  return {
    ...card,
    createdAt: row.createdAt,
    coverUrl: groupImageUrl(row.id, 'cover', row.coverUpdatedAt),
    rules: row.rules && row.rules.length > 0 ? row.rules : null,
    postCount: Number(totals[0]?.n ?? 0),
    founder: founder
      ? {
          userId: founder.userId,
          handle: founder.handle,
          displayName: founder.displayName,
          avatarUrl: avatarUrlFor(founder.userId, founder.avatarUpdatedAt),
        }
      : null,
    opensFrom:
      row.openingAnnouncedAt && card.role !== null
        ? new Date(row.openingAnnouncedAt.getTime() + GROUP_OPENING_NOTICE_HOURS * 3_600_000)
        : null,
    viewerRequested: requested.length > 0,
    viewerInvited: invited.length > 0,
    viewerNotifyPosts: alerts[0]?.on ?? false,
    viewerMuted: muted.length > 0,
  };
}

/**
 * Who is in a group: the founder, admins and moderators first, then the newest members. People the viewer
 * blocked, or who blocked the viewer, are left out.
 */
export async function listGroupMembers(
  groupId: string,
  viewerId: string | null,
  limit = GROUP_MEMBERS_PAGE_SIZE,
): Promise<GroupMember[]> {
  const viewer = viewerId ?? '';
  const rows = await getDb().execute<{
    user_id: string;
    handle: string;
    display_name: string;
    avatar_updated_at: Date | string | null;
    gender: string | null;
    role: GroupRole;
    joined_at: Date | string;
    viewer_follows: boolean;
  }>(sql`
    SELECT pr.user_id, pr.handle, pr.display_name, pr.avatar_updated_at, pr.gender,
      gm.role, gm.joined_at,
      EXISTS (
        SELECT 1 FROM ${follows} AS f WHERE f.follower_id = ${viewer} AND f.followee_id = pr.user_id
      ) AS viewer_follows
    FROM ${groupMembers} AS gm
    JOIN ${profiles} AS pr ON pr.user_id = gm.user_id
    WHERE gm.group_id = ${groupId}
      AND NOT EXISTS (
        SELECT 1 FROM ${blocks} AS b
        WHERE (b.blocker_id = ${viewer} AND b.blocked_id = pr.user_id)
           OR (b.blocker_id = pr.user_id AND b.blocked_id = ${viewer})
      )
    ORDER BY CASE gm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'moderator' THEN 2 ELSE 3 END,
      gm.joined_at DESC
    LIMIT ${limit}
  `);
  return rows.map((row) => ({
    userId: row.user_id,
    handle: row.handle,
    displayName: row.display_name,
    avatarUrl: avatarUrlFor(row.user_id, row.avatar_updated_at),
    role: row.role,
    joinedAt: new Date(row.joined_at),
    feminine: row.gender === 'female',
    viewerFollows: Boolean(row.viewer_follows),
  }));
}

/** For each post id, the group it was published into, and whether it must stay inside it. */
export async function attachGroups<
  T extends { id: string; group: { id: string; name: string; private: boolean } | null },
>(views: T[]): Promise<T[]> {
  if (views.length === 0) return views;
  const rows = await getDb()
    .select({
      postId: schema.posts.id,
      id: groups.id,
      name: groups.name,
      kept: keptInGroup,
    })
    .from(schema.posts)
    .innerJoin(groups, eq(groups.id, schema.posts.groupId))
    .where(
      inArray(
        schema.posts.id,
        views.map((view) => view.id),
      ),
    );
  if (rows.length === 0) return views;
  const byPost = new Map(
    rows.map((row) => [row.postId, { id: row.id, name: row.name, private: row.kept }]),
  );
  return views.map((view) => ({ ...view, group: byPost.get(view.id) ?? null }));
}
