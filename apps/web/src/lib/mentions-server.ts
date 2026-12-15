import 'server-only';
import { schema } from '@workspace/db';
import { and, eq, inArray, or } from 'drizzle-orm';
import { getDb } from './db';
import { extractMentions } from './mentions';
import { notify } from './notifications';

const { profiles, blocks } = schema;

/**
 * Tell the readers mentioned in `text` about the post, once each. Leaves out the author, anyone
 * in `skip` (a reply's parent author, already told by the reply), unknown handles and readers
 * with a block either way; `notify` itself drops readers who muted the author. Best effort, like
 * every notification: it never fails the publish or edit that caused it.
 */
export async function notifyMentions({
  authorId,
  postId,
  text,
  previousText = null,
  skip = [],
}: {
  authorId: string;
  postId: string;
  text: string | null;
  /** On an edit, the text before it: readers mentioned there were already told. */
  previousText?: string | null;
  skip?: readonly string[];
}): Promise<void> {
  const already = new Set(extractMentions(previousText));
  const handles = extractMentions(text).filter((handle) => !already.has(handle));
  if (handles.length === 0) return;
  try {
    const db = getDb();
    const found = await db
      .select({ userId: profiles.userId })
      .from(profiles)
      .where(inArray(profiles.handle, handles));
    const candidates = found
      .map((row) => row.userId)
      .filter((id) => id !== authorId && !skip.includes(id));
    if (candidates.length === 0) return;
    const blocked = await db
      .select({ blockerId: blocks.blockerId, blockedId: blocks.blockedId })
      .from(blocks)
      .where(
        or(
          and(eq(blocks.blockerId, authorId), inArray(blocks.blockedId, candidates)),
          and(eq(blocks.blockedId, authorId), inArray(blocks.blockerId, candidates)),
        ),
      );
    const cut = new Set(blocked.flatMap((row) => [row.blockerId, row.blockedId]));
    const recipients = candidates.filter((id) => !cut.has(id));
    await notify(
      ...recipients.map((recipientId) => ({
        recipientId,
        actorId: authorId,
        kind: 'mention' as const,
        postId,
        // Mentioned again in the same post while still unread: one notification.
        groupKey: `mention:${postId}`,
      })),
    );
  } catch (error) {
    console.error('mention notifications failed', error);
  }
}
