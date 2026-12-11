import 'server-only';
import { schema } from '@workspace/db';
import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm';
import { getDb } from './db';
import { POLL_DURATION_MS, POLLS_PER_DAY, type NewPoll, type PollView } from './poll-rules';

const { polls, pollOptions, pollVotes, posts } = schema;

export class PollError extends Error {
  constructor(
    readonly code: 'rate_limited' | 'not_found' | 'closed' | 'already_voted' | 'bad_option',
  ) {
    super(code);
  }
}

export const POLL_ERROR_MESSAGES: Record<PollError['code'], string> = {
  rate_limited: 'نشرت استطلاعات كثيرة اليوم. عُد غدًا.',
  not_found: 'لم نجد هذا الاستطلاع.',
  closed: 'أُغلق التصويت في هذا الاستطلاع.',
  already_voted: 'صوّتَ مسبقًا في هذا الاستطلاع.',
  bad_option: 'اختر أحد الخيارات.',
};

/** Publish a poll: a post whose text is the question, with its options. */
export async function createPoll(authorId: string, input: NewPoll): Promise<string> {
  const db = getDb();
  const [recent] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(polls)
    .innerJoin(posts, eq(posts.id, polls.postId))
    .where(
      and(eq(posts.authorId, authorId), gt(polls.createdAt, new Date(Date.now() - 86_400_000))),
    );
  if ((recent?.n ?? 0) >= POLLS_PER_DAY) throw new PollError('rate_limited');

  const now = new Date();
  const ms = POLL_DURATION_MS[input.duration];
  return db.transaction(async (tx) => {
    const [post] = await tx
      .insert(posts)
      .values({
        authorId,
        kind: 'thought',
        body: input.question,
        attribution: 'original',
      })
      .returning({ id: posts.id });
    const postId = post!.id;
    await tx.insert(polls).values({
      postId,
      closesAt: ms === null ? null : new Date(now.getTime() + ms),
    });
    await tx
      .insert(pollOptions)
      .values(input.options.map((label, position) => ({ postId, position, label })));
    return postId;
  });
}

/** Cast the reader's one, final vote. */
export async function votePoll(userId: string, postId: string, optionId: string): Promise<void> {
  const db = getDb();
  const [poll] = await db.select().from(polls).where(eq(polls.postId, postId)).limit(1);
  if (!poll) throw new PollError('not_found');
  if (poll.closesAt && poll.closesAt.getTime() <= Date.now()) throw new PollError('closed');
  const [option] = await db
    .select({ id: pollOptions.id })
    .from(pollOptions)
    .where(and(eq(pollOptions.id, optionId), eq(pollOptions.postId, postId)))
    .limit(1);
  if (!option) throw new PollError('bad_option');
  const added = await db
    .insert(pollVotes)
    .values({ postId, userId, optionId })
    .onConflictDoNothing()
    .returning({ id: pollVotes.postId });
  if (added.length === 0) throw new PollError('already_voted');
}

/**
 * Give each poll post its poll. The counts reach the browser only for someone who may
 * see the result: who has voted, the author, or anyone once voting has closed.
 */
export async function attachPolls<
  T extends { id: string; poll: PollView | null; viewer: { isAuthor: boolean } },
>(views: T[], viewerId: string | null): Promise<T[]> {
  if (views.length === 0) return views;
  const db = getDb();
  const ids = views.map((view) => view.id);
  const found = await db.select().from(polls).where(inArray(polls.postId, ids));
  if (found.length === 0) return views;
  const pollIds = found.map((poll) => poll.postId);

  const [options, counts, mine] = await Promise.all([
    db
      .select()
      .from(pollOptions)
      .where(inArray(pollOptions.postId, pollIds))
      .orderBy(asc(pollOptions.postId), asc(pollOptions.position)),
    db
      .select({ optionId: pollVotes.optionId, n: sql<number>`count(*)::int` })
      .from(pollVotes)
      .where(inArray(pollVotes.postId, pollIds))
      .groupBy(pollVotes.optionId),
    viewerId
      ? db
          .select({ postId: pollVotes.postId, optionId: pollVotes.optionId })
          .from(pollVotes)
          .where(and(eq(pollVotes.userId, viewerId), inArray(pollVotes.postId, pollIds)))
      : Promise.resolve([]),
  ]);
  const votesByOption = new Map(counts.map((row) => [row.optionId, row.n]));
  const myVote = new Map(mine.map((row) => [row.postId, row.optionId]));
  const now = Date.now();
  const byPost = new Map(found.map((poll) => [poll.postId, poll]));

  return views.map((view) => {
    const poll = byPost.get(view.id);
    if (!poll) return view;
    const closed = poll.closesAt !== null && poll.closesAt.getTime() <= now;
    const mineId = myVote.get(view.id) ?? null;
    const showResults = closed || mineId !== null || view.viewer.isAuthor;
    const own = options.filter((option) => option.postId === view.id);
    const total = own.reduce((sum, option) => sum + (votesByOption.get(option.id) ?? 0), 0);
    const result: PollView = {
      options: own.map((option) => ({
        id: option.id,
        label: option.label,
        votes: showResults ? (votesByOption.get(option.id) ?? 0) : null,
      })),
      total: showResults ? total : null,
      myOptionId: mineId,
      closesAt: poll.closesAt?.toISOString() ?? null,
      closed,
    };
    return { ...view, poll: result };
  });
}
