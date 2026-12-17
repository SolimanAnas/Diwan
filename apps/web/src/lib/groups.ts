import 'server-only';
import { schema } from '@workspace/db';
import { and, count, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { avatarUrlFor } from './avatar';
import { getDb } from './db';
import {
  GROUP_ACTIVE_WINDOW_DAYS,
  GROUP_MEMBERS_PAGE_SIZE,
  GROUPS_OWNED_MAX,
  GROUPS_PAGE_SIZE,
  groupImageUrl,
  type GroupCard,
  type GroupCategory,
  type GroupDetail,
  type GroupMember,
  type GroupMemberPreview,
  type GroupSummary,
  type GroupSettings,
  type NewGroup,
} from './group-rules';

const { groups, groupMembers, groupImages, posts, profiles, follows, blocks } = schema;

export class GroupError extends Error {
  constructor(
    public readonly code:
      'not_found' | 'limit' | 'owner_cannot_leave' | 'not_member' | 'forbidden' | 'name_mismatch',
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
};

/** The columns every group listing needs. */
const groupColumns = {
  id: groups.id,
  name: groups.name,
  description: groups.description,
  category: groups.category,
  iconUpdatedAt: groups.iconUpdatedAt,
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

/** Join an open group. Joining twice is harmless. */
export async function joinGroup(userId: string, groupId: string): Promise<void> {
  if (!(await exists(groupId))) throw new GroupError('not_found');
  await getDb().insert(groupMembers).values({ groupId, userId }).onConflictDoNothing();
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

/** The viewer's role in a group, or null. */
export async function groupRole(groupId: string, userId: string | null) {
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

/** The founder changes the group's name, description, category or rules. */
export async function updateGroup(
  userId: string,
  groupId: string,
  input: GroupSettings,
): Promise<void> {
  await requireOwner(groupId, userId);
  await getDb()
    .update(groups)
    .set({
      name: input.name,
      description: input.description,
      category: input.category,
      rules: input.rules,
      updatedAt: new Date(),
    })
    .where(eq(groups.id, groupId));
}

/**
 * The founder deletes the group. Its members and pictures go with it; its posts stay in
 * the majlis without the group's name. `confirmName` must match the name exactly.
 */
export async function deleteGroup(
  userId: string,
  groupId: string,
  confirmName: string,
): Promise<void> {
  await requireOwner(groupId, userId);
  const [row] = await getDb()
    .select({ name: groups.name })
    .from(groups)
    .where(eq(groups.id, groupId));
  if (!row) throw new GroupError('not_found');
  if (confirmName.trim().replace(/\s+/gu, ' ') !== row.name) throw new GroupError('name_mismatch');
  await getDb().delete(groups).where(eq(groups.id, groupId));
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
};

function summaries(
  rows: GroupRow[],
  counts: Map<string, number>,
  roles: Map<string, 'owner' | 'member'>,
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
    previewMembers: previews.get(group.id) ?? [],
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
  };
}

/**
 * Who is in a group: the founder first, then the newest members. People the viewer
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
    role: 'owner' | 'member';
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
    ORDER BY (gm.role = 'owner') DESC, gm.joined_at DESC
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

/** For each post id, the group it was published into. */
export async function attachGroups<
  T extends { id: string; group: { id: string; name: string } | null },
>(views: T[]): Promise<T[]> {
  if (views.length === 0) return views;
  const rows = await getDb()
    .select({ postId: schema.posts.id, id: groups.id, name: groups.name })
    .from(schema.posts)
    .innerJoin(groups, eq(groups.id, schema.posts.groupId))
    .where(
      inArray(
        schema.posts.id,
        views.map((view) => view.id),
      ),
    );
  if (rows.length === 0) return views;
  const byPost = new Map(rows.map((row) => [row.postId, { id: row.id, name: row.name }]));
  return views.map((view) => ({ ...view, group: byPost.get(view.id) ?? null }));
}
