import 'server-only';
import { schema } from '@workspace/db';
import { and, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { getDb } from './db';
import {
  GROUPS_OWNED_MAX,
  GROUPS_PAGE_SIZE,
  type GroupSummary,
  type NewGroup,
} from './group-rules';

const { groups, groupMembers } = schema;

export class GroupError extends Error {
  constructor(public readonly code: 'not_found' | 'limit' | 'owner_cannot_leave' | 'not_member') {
    super(code);
  }
}

export const GROUP_ERROR_MESSAGES: Record<GroupError['code'], string> = {
  not_found: 'لم نجد هذه المجموعة.',
  limit: `يمكنك تأسيس ${GROUPS_OWNED_MAX} مجموعات على الأكثر.`,
  owner_cannot_leave: 'مؤسس المجموعة لا يغادرها.',
  not_member: 'انضم إلى المجموعة أولًا لتنشر فيها.',
};

/** Found a group; the founder is its first member. */
export async function createGroup(userId: string, input: NewGroup): Promise<string> {
  return getDb().transaction(async (tx) => {
    const [owned] = await tx
      .select({ n: count() })
      .from(groupMembers)
      .where(and(eq(groupMembers.userId, userId), eq(groupMembers.role, 'owner')));
    if ((owned?.n ?? 0) >= GROUPS_OWNED_MAX) throw new GroupError('limit');
    const [group] = await tx
      .insert(groups)
      .values({ name: input.name, description: input.description, createdBy: userId })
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

function summaries(
  rows: { id: string; name: string; description: string | null }[],
  counts: Map<string, number>,
  roles: Map<string, 'owner' | 'member'>,
): GroupSummary[] {
  return rows.map((row) => ({
    ...row,
    memberCount: counts.get(row.id) ?? 0,
    role: roles.get(row.id) ?? null,
  }));
}

async function enrich(
  rows: { id: string; name: string; description: string | null }[],
  viewerId: string | null,
): Promise<GroupSummary[]> {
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
  const [row] = await getDb()
    .select({ id: groups.id, name: groups.name, description: groups.description })
    .from(groups)
    .where(eq(groups.id, id));
  if (!row) return null;
  return (await enrich([row], viewerId))[0] ?? null;
}

/** Groups with the most members first; the viewer's own are flagged. */
export async function listGroups(viewerId: string | null): Promise<GroupSummary[]> {
  const members = sql<number>`(SELECT count(*) FROM ${groupMembers} WHERE ${groupMembers.groupId} = ${groups.id})`;
  const rows = await getDb()
    .select({ id: groups.id, name: groups.name, description: groups.description })
    .from(groups)
    .orderBy(desc(members), desc(groups.createdAt))
    .limit(GROUPS_PAGE_SIZE);
  return enrich(rows, viewerId);
}

/** The groups a reader belongs to. */
export async function myGroups(userId: string): Promise<GroupSummary[]> {
  const rows = await getDb()
    .select({ id: groups.id, name: groups.name, description: groups.description })
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .where(eq(groupMembers.userId, userId))
    .orderBy(desc(groupMembers.joinedAt));
  return enrich(rows, userId);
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
