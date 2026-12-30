'use server';

import { schema } from '@workspace/db';
import { MATCHER_VERSION, VERIFIED_THRESHOLD } from '@workspace/matching';
import {
  and,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import { revalidatePath, updateTag } from 'next/cache';
import { z } from 'zod';
import { deleteAudio } from '@workspace/recognition/retention';
import { suggestAttribution, type AttributionSuggestion } from '@/lib/attribution';
import { unattachedRecording } from '@/lib/audio-access';
import { getDb } from '@/lib/db';
import { syncFramesQuietly } from '@/lib/frames-server';
import { LIBRARY_TAG } from '@/lib/library-tag';
import { notify } from '@/lib/notifications';
import {
  parseImageAlts,
  parseImageIds,
  poetryLinesSchema,
  POSTS_PER_HOUR,
  postInputSchema,
} from '@/lib/post-rules';
import { lockReplyTarget, postReadableInGroups } from '@/lib/group-access';
import { isBlockedEitherWay } from '@/lib/posts';
import { RECORDING_XP, RECORDING_XP_DAILY_LIMIT } from '@/lib/recording-points';
import { GROUP_ERROR_MESSAGES, groupRole, notifyGroupPost } from '@/lib/groups';
import { suspendedMessage } from '@/lib/suspension-rules';
import { activeSuspension } from '@/lib/suspensions';
import { ACTION_LIMIT_MESSAGE, withinActionLimit } from '@/lib/action-limits';
import { ATTRIBUTION_EVENTS } from '@/lib/moderation-attribution';
import { notifyMentions } from '@/lib/mentions-server';
import { getViewer } from '@/lib/viewer';
import { activePublicSharingConsent, getAudioStorage } from '@/lib/voice';

const { audioAssets, auditEvents, posts, postImages, verses, poems, playerDuelStats } = schema;

/** Live suggestion while composing a verse post. Signed-in readers only. */
export async function checkAttribution(
  sadr: string,
  ajuz: string,
): Promise<AttributionSuggestion | null> {
  const viewer = await getViewer();
  if (!viewer?.profile) return null;
  const parsed = poetryLinesSchema.safeParse([{ sadr, ajuz: ajuz || null }]);
  if (!parsed.success) return null;
  if (!(await withinActionLimit(viewer.user.id, 'attributionCheck'))) return null;
  return suggestAttribution(parsed.data[0]!);
}

export interface PublishState {
  status: 'idle' | 'published' | 'error';
  postId?: string;
  /** Points earned by this post (a poem recording). */
  xpEarned?: number;
  message?: string;
  fieldErrors?: Record<string, string>;
}

function fail(message: string, fieldErrors?: Record<string, string>): PublishState {
  return { status: 'error', message, fieldErrors };
}

/**
 * True when every id is a picture this reader uploaded that is free to use:
 * not attached to any post yet, or already attached to `postId` (editing).
 */
async function usableImages(ids: string[], ownerId: string, postId?: string): Promise<boolean> {
  if (!ids.length) return true;
  const rows = await getDb()
    .select({ id: postImages.id })
    .from(postImages)
    .where(
      and(
        inArray(postImages.id, ids),
        eq(postImages.ownerId, ownerId),
        postId
          ? or(isNull(postImages.postId), eq(postImages.postId, postId))
          : isNull(postImages.postId),
      ),
    );
  return rows.length === ids.length;
}

async function corpusVerse(id: string) {
  const [row] = await getDb()
    .select({ id: verses.id, verificationStatus: poems.verificationStatus })
    .from(verses)
    .innerJoin(poems, eq(poems.id, verses.poemId))
    .where(and(eq(verses.id, id), eq(poems.isPublished, true)))
    .limit(1);
  return row ?? null;
}

const PARENT_GONE = 'المنشور الذي ترد عليه لم يعد موجودًا.';

/**
 * Publish a post or a reply. The attribution label is always decided here, on
 * the server, by the matcher; the client only says what the reader confirmed.
 */
export async function publishPost(
  _previous: PublishState,
  formData: FormData,
): Promise<PublishState> {
  const viewer = await getViewer();
  if (!viewer?.profile) return fail('سجّل الدخول وأكمل ملفك لتنشر.');
  const suspension = await activeSuspension(viewer.user.id);
  if (suspension) return fail(suspendedMessage(suspension.until));

  let lines: unknown;
  try {
    lines = formData.get('lines') ? JSON.parse(String(formData.get('lines'))) : undefined;
  } catch {
    return fail('تعذّر قراءة الأبيات. أعد المحاولة.');
  }
  const parsed = postInputSchema.safeParse({
    kind: formData.get('kind'),
    libraryVerseId: String(formData.get('libraryVerseId') ?? ''),
    libraryPoemId: String(formData.get('libraryPoemId') ?? ''),
    lines,
    confirmedVerseId: String(formData.get('confirmedVerseId') ?? ''),
    claimedPoet: String(formData.get('claimedPoet') ?? ''),
    caption: String(formData.get('caption') ?? ''),
    body: String(formData.get('body') ?? ''),
    replyToId: String(formData.get('replyToId') ?? ''),
    audioAssetId: String(formData.get('audioAssetId') ?? ''),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? 'form');
      fieldErrors[field] ??= issue.message;
    }
    return fail(Object.values(fieldErrors)[0] ?? 'تحقّق من المدخلات.', fieldErrors);
  }
  const input = parsed.data;
  const db = getDb();

  const [recent] = await db
    .select({ value: count() })
    .from(posts)
    .where(
      and(
        eq(posts.authorId, viewer.user.id),
        gt(posts.createdAt, new Date(Date.now() - 3_600_000)),
      ),
    );
  if ((recent?.value ?? 0) >= POSTS_PER_HOUR) {
    return fail('نشرت كثيرًا في ساعة واحدة. استرح قليلًا ثم عُد.');
  }

  // Replies: the parent must be visible, and neither reader may have blocked the other.
  let replyToId: string | null = null;
  let threadRootId: string | null = null;
  let parentAuthorId: string | null = null;
  if (input.replyToId) {
    const [parentPost] = await db
      .select({ id: posts.id, authorId: posts.authorId, threadRootId: posts.threadRootId })
      .from(posts)
      .where(
        and(
          eq(posts.id, input.replyToId),
          isNull(posts.deletedAt),
          eq(posts.moderationState, 'visible'),
          postReadableInGroups(viewer.user.id),
        ),
      )
      .limit(1);
    if (!parentPost) return fail(PARENT_GONE);
    if (await isBlockedEitherWay(viewer.user.id, parentPost.authorId)) {
      return fail('لا يمكنك الرد على هذا المنشور.');
    }
    replyToId = parentPost.id;
    threadRootId = parentPost.threadRootId ?? parentPost.id;
    parentAuthorId = parentPost.authorId;
  }

  // Publishing into a group: top-level posts only, and only for its members.
  let groupId: string | null = null;
  const requestedGroup = z.uuid().safeParse(formData.get('groupId'));
  if (requestedGroup.success && !replyToId) {
    if (!(await groupRole(requestedGroup.data, viewer.user.id))) {
      return fail(GROUP_ERROR_MESSAGES.not_member);
    }
    groupId = requestedGroup.data;
  }

  const base = { authorId: viewer.user.id, replyToId, threadRootId, groupId };
  let values: typeof posts.$inferInsert;

  if (input.kind === 'thought') {
    values = { ...base, kind: 'thought', body: input.body, attribution: 'original' };
  } else if (input.kind === 'original') {
    // A reader's own poetry must not be a known verse.
    for (const line of input.lines) {
      const suggestion = await suggestAttribution(line);
      if (suggestion.best && suggestion.best.score >= VERIFIED_THRESHOLD) {
        const who = suggestion.best.poetName ? ` منسوب إلى ${suggestion.best.poetName}` : '';
        return fail(
          `«${line.sadr}» بيت معروف في المكتبة${who}. انشره بيتًا مقتبسًا، لا نصًّا من نظمك.`,
        );
      }
    }
    values = {
      ...base,
      kind: 'original',
      poetryLines: input.lines,
      body: input.caption,
      attribution: 'original',
    };
  } else if (input.kind === 'poem') {
    // A recording of a library poem: the link to the poem is known, like a library verse.
    const [poem] = await db
      .select({ id: poems.id, verificationStatus: poems.verificationStatus })
      .from(poems)
      .where(and(eq(poems.id, input.libraryPoemId), eq(poems.isPublished, true)))
      .limit(1);
    if (!poem) return fail('لم نجد القصيدة في المكتبة.');
    values = {
      ...base,
      kind: 'recitation',
      poemId: poem.id,
      body: input.caption,
      attribution: poem.verificationStatus === 'verified' ? 'verified' : 'likely',
      matchScore: 1,
      matcherVersion: 'library-link',
    };
  } else if (input.libraryVerseId) {
    // Shared straight from the library: the link is known.
    const verse = await corpusVerse(input.libraryVerseId);
    if (!verse) return fail('لم نجد البيت في المكتبة.');
    values = {
      ...base,
      kind: 'verse',
      verseId: verse.id,
      body: input.caption,
      attribution: verse.verificationStatus === 'verified' ? 'verified' : 'likely',
      matchScore: 1,
      matcherVersion: 'library-link',
    };
  } else {
    if (!input.lines || input.lines.length !== 1) return fail('اكتب بيتًا واحدًا.');
    const line = input.lines[0]!;
    const suggestion = await suggestAttribution(line);
    const confirmed =
      input.confirmedVerseId &&
      suggestion.alternatives.find((alt) => alt.verseId === input.confirmedVerseId);

    if (suggestion.decision === 'verified' && suggestion.best) {
      values = {
        ...base,
        kind: 'verse',
        poetryLines: [line],
        verseId: suggestion.best.verseId,
        body: input.caption,
        attribution: 'verified',
        matchScore: suggestion.best.score,
        matcherVersion: MATCHER_VERSION,
      };
    } else if (confirmed) {
      values = {
        ...base,
        kind: 'verse',
        poetryLines: [line],
        verseId: confirmed.verseId,
        body: input.caption,
        attribution: 'likely',
        matchScore: confirmed.score,
        matcherVersion: MATCHER_VERSION,
      };
    } else {
      values = {
        ...base,
        kind: 'verse',
        poetryLines: [line],
        body: input.caption,
        claimedPoet: input.claimedPoet,
        attribution: 'unverified',
        matchScore: suggestion.best?.score ?? 0,
        matcherVersion: MATCHER_VERSION,
      };
    }
  }

  // A recitation: the same text and the same attribution, plus the recording.
  // The label describes the text; the recording is shown as the author's voice.
  const audioAssetId = input.kind === 'thought' ? null : input.audioAssetId;
  if (audioAssetId) {
    if (!(await unattachedRecording(audioAssetId, viewer.user.id))) {
      return fail('التسجيل لم يعد متاحًا. سجّل من جديد.');
    }
    if (!(await activePublicSharingConsent(viewer.user.id))) {
      return fail('وافق على نشر تسجيلاتك أولًا، أو انشر دون تسجيل.');
    }
    values = { ...values, kind: 'recitation', audioAssetId };
  }

  // Points for a poem recording: a few a day, so recording is rewarded but not farmed.
  let xpEarned = 0;
  if (input.kind === 'poem') {
    const [today] = await db
      .select({ value: count() })
      .from(posts)
      .where(
        and(
          eq(posts.authorId, viewer.user.id),
          isNotNull(posts.poemId),
          eq(posts.kind, 'recitation'),
          gt(posts.createdAt, new Date(Date.now() - 86_400_000)),
        ),
      );
    if ((today?.value ?? 0) < RECORDING_XP_DAILY_LIMIT) xpEarned = RECORDING_XP;
  }

  const images = parseImageIds(formData.getAll('imageId'));
  if (!images.ok) return fail(images.message);
  const imageIds = images.ids;
  if (!(await usableImages(imageIds, viewer.user.id))) {
    return fail('إحدى الصور لم تعد متاحة. ارفعها من جديد.');
  }
  const alts = parseImageAlts(imageIds, (name) => formData.get(name));
  if (!alts.ok) return fail(alts.message);

  // A quote post: someone else's top-level post, shown beneath this one.
  let quotedAuthorId: string | null = null;
  const requestedQuote = z.uuid().safeParse(formData.get('quotedPostId'));
  if (requestedQuote.success && !replyToId) {
    const [quoted] = await db
      .select({ id: posts.id, authorId: posts.authorId })
      .from(posts)
      .where(
        and(
          eq(posts.id, requestedQuote.data),
          isNull(posts.replyToId),
          isNull(posts.deletedAt),
          eq(posts.moderationState, 'visible'),
          // A private group's posts stay inside it.
          sql`NOT EXISTS (SELECT 1 FROM ${schema.groups} AS g
            WHERE g.id = ${posts.groupId} AND g.visibility = 'private')`,
        ),
      )
      .limit(1);
    if (!quoted) return fail('المنشور الذي تقتبسه لم يعد موجودًا.');
    if (await isBlockedEitherWay(viewer.user.id, quoted.authorId)) {
      return fail('لا يمكنك اقتباس هذا المنشور.');
    }
    values.quotedPostId = quoted.id;
    quotedAuthorId = quoted.authorId;
  }

  const created = await db.transaction(async (tx) => {
    if (replyToId && !(await lockReplyTarget(tx, replyToId, threadRootId ?? replyToId))) {
      return null;
    }
    const [row] = await tx.insert(posts).values(values).returning({ id: posts.id });
    for (const [position, imageId] of imageIds.entries()) {
      await tx
        .update(postImages)
        .set({ postId: row!.id, position, altText: alts.alts.get(imageId) ?? null })
        .where(eq(postImages.id, imageId));
    }
    if (audioAssetId) {
      // Attached: kept as long as the post (no expiry), heard by others only
      // while the post is visible and the author allows public sharing.
      await tx
        .update(audioAssets)
        .set({ deleteAfter: null, visibility: 'public', purpose: replyToId ? 'reply' : 'post' })
        .where(eq(audioAssets.id, audioAssetId));
    }
    if (xpEarned > 0) {
      await tx
        .insert(playerDuelStats)
        .values({ userId: viewer.user.id, xp: xpEarned })
        .onConflictDoUpdate({
          target: playerDuelStats.userId,
          set: { xp: sql`${playerDuelStats.xp} + ${xpEarned}` },
        });
    }
    return row!;
  });
  if (!created) return fail(PARENT_GONE);
  revalidatePath('/feed');
  revalidatePath('/duels');
  // A poem's page asks for recordings only once the library snapshot knows there are some.
  if (values.poemId) updateTag(LIBRARY_TAG);
  if (threadRootId) revalidatePath(`/posts/${threadRootId}`);
  if (parentAuthorId) {
    await notify({
      recipientId: parentAuthorId,
      actorId: viewer.user.id,
      kind: 'reply',
      postId: created.id,
    });
  }
  if (quotedAuthorId) {
    await notify({
      recipientId: quotedAuthorId,
      actorId: viewer.user.id,
      kind: 'quote',
      postId: created.id,
    });
  }
  await notifyMentions({
    authorId: viewer.user.id,
    postId: created.id,
    text: values.body ?? null,
    skip: [parentAuthorId, quotedAuthorId].filter((id): id is string => Boolean(id)),
  });
  if (groupId) {
    await notifyGroupPost(groupId, created.id, viewer.user.id);
    revalidatePath(`/groups/${groupId}`);
  }
  await syncFramesQuietly(viewer.user.id);
  return { status: 'published', postId: created.id, xpEarned };
}

/** Delete one's own post (soft delete: replies keep their place in the thread). */
export async function deletePost(postId: string): Promise<{ ok: boolean }> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false };
  const db = getDb();
  const updated = await db
    .update(posts)
    .set({ deletedAt: new Date() })
    .where(and(eq(posts.id, postId), eq(posts.authorId, viewer.user.id), isNull(posts.deletedAt)))
    .returning({ id: posts.id, audioAssetId: posts.audioAssetId, poemId: posts.poemId });
  // A deleted recitation takes its recording with it.
  const audioId = updated[0]?.audioAssetId;
  if (audioId) {
    const [asset] = await db
      .select({ id: audioAssets.id, storageKey: audioAssets.storageKey })
      .from(audioAssets)
      .where(and(eq(audioAssets.id, audioId), isNull(audioAssets.deletedAt)));
    if (asset) await deleteAudio(db, getAudioStorage(), [asset]);
  }
  revalidatePath('/feed');
  if (updated[0]?.poemId) updateTag(LIBRARY_TAG);
  return { ok: updated.length > 0 };
}

export interface EditState {
  status: 'idle' | 'saved' | 'error';
  message?: string;
}

/**
 * Edit one's own post. Changed quotes are matched afresh; a linked library
 * entry, an editorial correction, or a recording is never rewritten.
 */
export async function editPost(postId: string, formData: FormData): Promise<EditState> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { status: 'error', message: 'سجّل الدخول أولًا.' };
  const suspension = await activeSuspension(viewer.user.id);
  if (suspension) return { status: 'error', message: suspendedMessage(suspension.until) };
  if (!(await withinActionLimit(viewer.user.id, 'editPost'))) {
    return { status: 'error', message: ACTION_LIMIT_MESSAGE };
  }
  const db = getDb();
  const [post] = await db
    .select({
      id: posts.id,
      kind: posts.kind,
      threadRootId: posts.threadRootId,
      attribution: posts.attribution,
      body: posts.body,
      editedAt: posts.editedAt,
    })
    .from(posts)
    .where(
      and(
        eq(posts.id, postId),
        eq(posts.authorId, viewer.user.id),
        isNull(posts.deletedAt),
        eq(posts.moderationState, 'visible'),
      ),
    )
    .limit(1);
  if (!post) return { status: 'error', message: 'لا يمكن تعديل هذا المنشور.' };

  const prose = postInputSchema.safeParse({
    kind: 'thought',
    body: String(formData.get('body') ?? ''),
    replyToId: '',
  });
  const caption = postInputSchema.safeParse({
    kind: 'original',
    lines: [{ sadr: 'ا', ajuz: null }],
    caption: String(formData.get('body') ?? ''),
    replyToId: '',
  });

  const changes: Partial<typeof posts.$inferInsert> = { editedAt: new Date() };
  if (post.kind === 'thought') {
    if (!prose.success) {
      return { status: 'error', message: prose.error.issues[0]?.message ?? 'تحقّق من النص.' };
    }
    changes.body = prose.data.kind === 'thought' ? prose.data.body : null;
  } else {
    if (!caption.success) {
      return { status: 'error', message: caption.error.issues[0]?.message ?? 'تحقّق من النص.' };
    }
    changes.body = caption.data.kind === 'original' ? caption.data.caption : null;
    if (
      post.kind === 'original' ||
      (post.kind === 'recitation' && post.attribution === 'original')
    ) {
      let lines: unknown;
      try {
        lines = JSON.parse(String(formData.get('lines') ?? ''));
      } catch {
        return { status: 'error', message: 'تعذّر قراءة الأبيات.' };
      }
      const parsedLines = poetryLinesSchema.safeParse(lines);
      if (!parsedLines.success) {
        return {
          status: 'error',
          message: parsedLines.error.issues[0]?.message ?? 'تحقّق من الأبيات.',
        };
      }
      // Own poetry must not be turned into a known verse by editing.
      for (const line of parsedLines.data) {
        const suggestion = await suggestAttribution(line);
        if (suggestion.best && suggestion.best.score >= VERIFIED_THRESHOLD) {
          return {
            status: 'error',
            message: `«${line.sadr}» بيت معروف في المكتبة. انشره بيتًا مقتبسًا، لا نصًّا من نظمك.`,
          };
        }
      }
      changes.poetryLines = parsedLines.data;
    } else if (post.kind === 'verse' && formData.has('lines')) {
      let lines: unknown;
      try {
        lines = JSON.parse(String(formData.get('lines')));
      } catch {
        return { status: 'error', message: 'تعذّر قراءة البيت.' };
      }
      const parsed = poetryLinesSchema.safeParse(lines);
      if (!parsed.success || parsed.data.length !== 1) {
        return { status: 'error', message: 'اكتب بيتًا واحدًا.' };
      }
      const [line] = parsed.data;
      const suggestion = await suggestAttribution(line!);
      const match = suggestion.decision === 'verified' ? suggestion.best : null;
      changes.poetryLines = parsed.data;
      changes.verseId = match?.verseId ?? null;
      changes.claimedPoet = null;
      changes.attribution = match ? 'verified' : 'unverified';
      changes.matchScore = suggestion.best?.score ?? 0;
      changes.matcherVersion = MATCHER_VERSION;
    }
  }

  // The editor sends the full, ordered list of pictures once the reader touched them.
  const imagesChanged = formData.get('imagesChanged') === '1';
  const images = parseImageIds(imagesChanged ? formData.getAll('imageId') : []);
  if (!images.ok) return { status: 'error', message: images.message };
  const imageIds = images.ids;
  if (!(await usableImages(imageIds, viewer.user.id, post.id))) {
    return { status: 'error', message: 'إحدى الصور لم تعد متاحة. ارفعها من جديد.' };
  }
  const alts = parseImageAlts(imageIds, (name) => formData.get(name));
  if (!alts.ok) return { status: 'error', message: alts.message };

  const outcome = await db.transaction(async (tx) => {
    // Lock against public correction changes and do not overwrite a newer edit.
    const [current] = await tx
      .select({ id: posts.id })
      .from(posts)
      .where(
        and(
          eq(posts.id, post.id),
          eq(posts.authorId, viewer.user.id),
          isNull(posts.deletedAt),
          eq(posts.moderationState, 'visible'),
          post.editedAt ? eq(posts.editedAt, post.editedAt) : isNull(posts.editedAt),
        ),
      )
      .for('update');
    if (!current) return 'stale';
    if (post.kind === 'verse' && changes.poetryLines) {
      const [latest] = await tx
        .select({ action: auditEvents.action })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.targetType, 'post'),
            eq(auditEvents.targetId, post.id),
            inArray(auditEvents.action, [ATTRIBUTION_EVENTS.correct, ATTRIBUTION_EVENTS.withdraw]),
          ),
        )
        .orderBy(desc(auditEvents.id))
        .limit(1);
      if (latest?.action === ATTRIBUTION_EVENTS.correct) return 'corrected';
    }
    await tx.update(posts).set(changes).where(eq(posts.id, post.id));
    if (imagesChanged) {
      const dropped = imageIds.length
        ? and(eq(postImages.postId, post.id), notInArray(postImages.id, imageIds))
        : eq(postImages.postId, post.id);
      await tx.delete(postImages).where(dropped);
      for (const [position, imageId] of imageIds.entries()) {
        await tx
          .update(postImages)
          .set({ postId: post.id, position, altText: alts.alts.get(imageId) ?? null })
          .where(eq(postImages.id, imageId));
      }
    }
    return 'saved';
  });
  if (outcome === 'stale') {
    return { status: 'error', message: 'تغيّر المنشور. حدّث الصفحة وأعد المحاولة.' };
  }
  if (outcome === 'corrected') {
    return { status: 'error', message: 'لا يمكن تعديل بيتٍ عليه تصحيح للنسبة.' };
  }
  revalidatePath('/feed');
  revalidatePath(`/posts/${post.threadRootId ?? post.id}`);
  revalidatePath(`/posts/${post.id}`);
  if (changes.body !== undefined) {
    // Only readers newly mentioned by the edit are told.
    await notifyMentions({
      authorId: viewer.user.id,
      postId: post.id,
      text: changes.body,
      previousText: post.body,
    });
  }
  return { status: 'saved' };
}
