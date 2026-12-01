'use server';

import { schema } from '@workspace/db';
import { MATCHER_VERSION, VERIFIED_THRESHOLD } from '@workspace/matching';
import { and, count, eq, gt, isNull } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { deleteAudio } from '@workspace/recognition/retention';
import { suggestAttribution, type AttributionSuggestion } from '@/lib/attribution';
import { unattachedRecording } from '@/lib/audio-access';
import { getDb } from '@/lib/db';
import { poetryLinesSchema, POSTS_PER_HOUR, postInputSchema } from '@/lib/post-rules';
import { isBlockedEitherWay } from '@/lib/posts';
import { getViewer } from '@/lib/viewer';
import { activePublicSharingConsent, getAudioStorage } from '@/lib/voice';

const { audioAssets, posts, verses, poems } = schema;

/** Live suggestion while composing a verse post. Signed-in readers only. */
export async function checkAttribution(
  sadr: string,
  ajuz: string,
): Promise<AttributionSuggestion | null> {
  const viewer = await getViewer();
  if (!viewer?.profile) return null;
  const parsed = poetryLinesSchema.safeParse([{ sadr, ajuz: ajuz || null }]);
  if (!parsed.success) return null;
  return suggestAttribution(parsed.data[0]!);
}

export interface PublishState {
  status: 'idle' | 'published' | 'error';
  postId?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
}

function fail(message: string, fieldErrors?: Record<string, string>): PublishState {
  return { status: 'error', message, fieldErrors };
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

  let lines: unknown;
  try {
    lines = formData.get('lines') ? JSON.parse(String(formData.get('lines'))) : undefined;
  } catch {
    return fail('تعذّر قراءة الأبيات. أعد المحاولة.');
  }
  const parsed = postInputSchema.safeParse({
    kind: formData.get('kind'),
    libraryVerseId: String(formData.get('libraryVerseId') ?? ''),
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
  if (input.replyToId) {
    const [parentPost] = await db
      .select({ id: posts.id, authorId: posts.authorId, threadRootId: posts.threadRootId })
      .from(posts)
      .where(
        and(
          eq(posts.id, input.replyToId),
          isNull(posts.deletedAt),
          eq(posts.moderationState, 'visible'),
        ),
      )
      .limit(1);
    if (!parentPost) return fail('المنشور الذي ترد عليه لم يعد موجودًا.');
    if (await isBlockedEitherWay(viewer.user.id, parentPost.authorId)) {
      return fail('لا يمكنك الرد على هذا المنشور.');
    }
    replyToId = parentPost.id;
    threadRootId = parentPost.threadRootId ?? parentPost.id;
  }

  const base = { authorId: viewer.user.id, replyToId, threadRootId };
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

  const created = await db.transaction(async (tx) => {
    const [row] = await tx.insert(posts).values(values).returning({ id: posts.id });
    if (audioAssetId) {
      // Attached: kept as long as the post (no expiry), heard by others only
      // while the post is visible and the author allows public sharing.
      await tx
        .update(audioAssets)
        .set({ deleteAfter: null, visibility: 'public', purpose: replyToId ? 'reply' : 'post' })
        .where(eq(audioAssets.id, audioAssetId));
    }
    return row;
  });
  revalidatePath('/feed');
  if (threadRootId) revalidatePath(`/posts/${threadRootId}`);
  return { status: 'published', postId: created!.id };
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
    .returning({ id: posts.id, audioAssetId: posts.audioAssetId });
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
  return { ok: updated.length > 0 };
}
