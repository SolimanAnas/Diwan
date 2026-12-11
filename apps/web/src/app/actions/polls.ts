'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getPost } from '@/lib/posts';
import { newPollSchema, type PollView } from '@/lib/poll-rules';
import { createPoll, PollError, POLL_ERROR_MESSAGES, votePoll } from '@/lib/polls';
import { suspendedMessage } from '@/lib/suspension-rules';
import { activeSuspension } from '@/lib/suspensions';
import { getViewer } from '@/lib/viewer';

export interface NewPollState {
  message?: string;
}

/** Publish a poll to the majlis, then open it. */
export async function createPollAction(
  _previous: NewPollState,
  formData: FormData,
): Promise<NewPollState> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { message: 'سجّل الدخول وأكمل ملفك لتنشر.' };
  const suspension = await activeSuspension(viewer.user.id);
  if (suspension) return { message: suspendedMessage(suspension.until) };
  const parsed = newPollSchema.safeParse({
    question: String(formData.get('question') ?? ''),
    // Blank option fields are simply left out.
    options: formData
      .getAll('option')
      .map((value) => String(value).trim())
      .filter((value) => value !== ''),
    duration: formData.get('duration'),
  });
  if (!parsed.success) return { message: parsed.error.issues[0]?.message ?? 'تحقّق من المدخلات.' };
  let id: string;
  try {
    id = await createPoll(viewer.user.id, parsed.data);
  } catch (error) {
    if (error instanceof PollError) return { message: POLL_ERROR_MESSAGES[error.code] };
    throw error;
  }
  revalidatePath('/feed');
  redirect(`/posts/${id}`);
}

export type VoteResult = { ok: true; poll: PollView } | { ok: false; message: string };

/** Cast the reader's vote; answers with the poll as they now see it. */
export async function votePollAction(postId: string, optionId: string): Promise<VoteResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول لتصوّت.' };
  if (!z.uuid().safeParse(postId).success || !z.uuid().safeParse(optionId).success) {
    return { ok: false, message: POLL_ERROR_MESSAGES.bad_option };
  }
  // The post must be visible to this reader (not hidden, deleted or from a blocked author).
  if (!(await getPost(postId, viewer.user.id))) {
    return { ok: false, message: POLL_ERROR_MESSAGES.not_found };
  }
  try {
    await votePoll(viewer.user.id, postId, optionId);
  } catch (error) {
    if (!(error instanceof PollError)) throw error;
    if (error.code !== 'already_voted') {
      return { ok: false, message: POLL_ERROR_MESSAGES[error.code] };
    }
  }
  const post = await getPost(postId, viewer.user.id);
  if (!post?.poll) return { ok: false, message: POLL_ERROR_MESSAGES.not_found };
  revalidatePath('/feed');
  return { ok: true, poll: post.poll };
}
