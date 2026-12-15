'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import {
  DUEL_ERROR_MESSAGES,
  DuelError,
  cancelDuel,
  confirmVerse,
  createDuel,
  declineDuelInvite,
  forfeitDuel,
  joinDuel,
  passTurn,
  previewText,
  reviewVerse,
  submitText,
} from '@/lib/duels/service';
import {
  BOT_LEVELS,
  DUEL_LETTERS,
  INVITE_TTL_MINUTES,
  MAX_VERSE_CHARS,
  STRIKE_OPTIONS,
  TURN_SECONDS_OPTIONS,
  type DuelActionResult,
  type VersePreviewResult,
} from '@/lib/duels/shared';
import { RECAP_ERROR_MESSAGES, RecapFailure, setRecapSharing } from '@/lib/duels/recap';
import { getDuelView } from '@/lib/duels/view';
import { getViewer } from '@/lib/viewer';

const duelId = z.uuid();
const turnNumber = z.number().int().min(1).max(1000);

export interface NewDuelState {
  message?: string;
}

const newDuelSchema = z
  .object({
    opponent: z.enum(['friend', 'library']),
    botLevel: z.enum(BOT_LEVELS).default('medium'),
    isRanked: z.boolean().default(false),
    mode: z.enum(['last_letter', 'same_letter']),
    letter: z.enum(DUEL_LETTERS).optional(),
    turnSeconds: z.coerce
      .number()
      .refine((value) => (TURN_SECONDS_OPTIONS as readonly number[]).includes(value)),
    strikesToLose: z.coerce
      .number()
      .refine((value) => (STRIKE_OPTIONS as readonly number[]).includes(value)),
    /** A challenge to one reader (تحداك …), open for `inviteTtl` minutes. */
    inviteeHandle: z.string().trim().min(1).max(40).optional(),
    inviteTtl: z.coerce
      .number()
      .refine((value) => (INVITE_TTL_MINUTES as readonly number[]).includes(value))
      .optional(),
  })
  .refine((value) => value.mode !== 'same_letter' || value.letter !== undefined, {
    message: 'اختر الحرف.',
    path: ['letter'],
  });

/** Create a duel against a friend (invite link) or the virtual opponent, then open it. */
export async function createDuelAction(
  _previous: NewDuelState,
  formData: FormData,
): Promise<NewDuelState> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { message: 'سجّل الدخول وأكمل ملفك أولًا.' };
  const parsed = newDuelSchema.safeParse({
    opponent: formData.get('opponent'),
    botLevel: formData.get('botLevel') || undefined,
    isRanked: formData.get('isRanked') === '1' || formData.get('isRanked') === 'true',
    mode: formData.get('mode'),
    letter: formData.get('letter') || undefined,
    turnSeconds: formData.get('turnSeconds'),
    strikesToLose: formData.get('strikesToLose'),
    inviteeHandle: formData.get('inviteeHandle') || undefined,
    inviteTtl: formData.get('inviteTtl') || undefined,
  });
  if (!parsed.success) {
    return { message: parsed.error.issues[0]?.message ?? DUEL_ERROR_MESSAGES.invalid_rules };
  }
  let id: string;
  try {
    const { inviteeHandle, inviteTtl, ...rules } = parsed.data;
    id = await createDuel(
      viewer.user.id,
      {
        ...rules,
        letter: rules.mode === 'same_letter' ? (rules.letter ?? null) : null,
      },
      inviteeHandle && inviteTtl ? { inviteeHandle, ttlMinutes: inviteTtl } : undefined,
    );
  } catch (error) {
    if (error instanceof DuelError) return { message: DUEL_ERROR_MESSAGES[error.code] };
    throw error;
  }
  redirect(`/duels/${id}`);
}

export interface JoinState {
  message?: string;
}

export async function joinDuelAction(_previous: JoinState, formData: FormData): Promise<JoinState> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { message: 'سجّل الدخول وأكمل ملفك أولًا.' };
  const code = z
    .string()
    .regex(/^[\w-]{8,32}$/u)
    .safeParse(formData.get('code'));
  if (!code.success) return { message: DUEL_ERROR_MESSAGES.not_found };
  let id: string;
  try {
    id = await joinDuel(viewer.user.id, code.data);
  } catch (error) {
    if (error instanceof DuelError) return { message: DUEL_ERROR_MESSAGES[error.code] };
    throw error;
  }
  redirect(`/duels/${id}`);
}

/** The invited reader turns a challenge down. */
export async function declineDuelInviteAction(id: string): Promise<{ message: string } | void> {
  const viewer = await getViewer();
  if (!viewer?.profile || !duelId.safeParse(id).success) return { message: 'غير مسموح.' };
  try {
    await declineDuelInvite(viewer.user.id, id);
  } catch (error) {
    if (error instanceof DuelError) return { message: DUEL_ERROR_MESSAGES[error.code] };
    throw error;
  }
  redirect('/duels');
}

export async function cancelDuelAction(id: string): Promise<{ message: string } | void> {
  const viewer = await getViewer();
  if (!viewer?.profile || !duelId.safeParse(id).success) return { message: 'غير مسموح.' };
  try {
    await cancelDuel(viewer.user.id, id);
  } catch (error) {
    if (error instanceof DuelError) return { message: DUEL_ERROR_MESSAGES[error.code] };
    throw error;
  }
  redirect('/duels');
}

/** Run a duel command and answer with the fresh view (or why it failed, with the view). */
async function command(
  id: string,
  run: (userId: string) => Promise<void>,
): Promise<DuelActionResult> {
  const viewer = await getViewer();
  if (!viewer?.profile || !duelId.safeParse(id).success) {
    return { ok: false, message: 'سجّل الدخول أولًا.' };
  }
  try {
    await run(viewer.user.id);
  } catch (error) {
    if (!(error instanceof DuelError)) throw error;
    return {
      ok: false,
      message: DUEL_ERROR_MESSAGES[error.code],
      code: error.code,
      view: await getDuelView(id, viewer.user.id),
    };
  }
  const view = await getDuelView(id, viewer.user.id);
  return view ? { ok: true, view } : { ok: false, message: DUEL_ERROR_MESSAGES.not_found };
}

export async function submitVerseTextAction(
  id: string,
  turn: number,
  text: string,
  libraryVerseId?: string,
): Promise<DuelActionResult> {
  if (!turnNumber.safeParse(turn).success) return { ok: false, message: 'دور غير صالح.' };
  if (typeof text !== 'string' || text.length > MAX_VERSE_CHARS * 2) {
    return { ok: false, message: DUEL_ERROR_MESSAGES.bad_text };
  }
  if (libraryVerseId !== undefined && !z.string().uuid().safeParse(libraryVerseId).success) {
    return { ok: false, message: DUEL_ERROR_MESSAGES.library_text_unavailable };
  }
  return command(id, (userId) => submitText(userId, id, turn, text, libraryVerseId));
}

/** Check a verse against the library and the rules, without sending it (see `previewText`). */
export async function checkVerseAction(
  id: string,
  turn: number,
  text: string,
): Promise<VersePreviewResult> {
  if (!turnNumber.safeParse(turn).success) return { ok: false, message: 'دور غير صالح.' };
  if (typeof text !== 'string' || text.length > MAX_VERSE_CHARS * 2) {
    return { ok: false, message: DUEL_ERROR_MESSAGES.bad_text };
  }
  const viewer = await getViewer();
  if (!viewer?.profile || !duelId.safeParse(id).success) {
    return { ok: false, message: 'سجّل الدخول أولًا.' };
  }
  try {
    return { ok: true, preview: await previewText(viewer.user.id, id, turn, text) };
  } catch (error) {
    if (!(error instanceof DuelError)) throw error;
    return { ok: false, message: DUEL_ERROR_MESSAGES[error.code], code: error.code };
  }
}

export async function confirmVerseAction(id: string, turn: number): Promise<DuelActionResult> {
  if (!turnNumber.safeParse(turn).success) return { ok: false, message: 'دور غير صالح.' };
  return command(id, (userId) => confirmVerse(userId, id, turn));
}

export async function reviewVerseAction(
  id: string,
  turn: number,
  accept: boolean,
): Promise<DuelActionResult> {
  if (!turnNumber.safeParse(turn).success || typeof accept !== 'boolean') {
    return { ok: false, message: 'طلب غير صالح.' };
  }
  return command(id, (userId) => reviewVerse(userId, id, turn, accept));
}

export async function passTurnAction(id: string, turn: number): Promise<DuelActionResult> {
  if (!turnNumber.safeParse(turn).success) return { ok: false, message: 'دور غير صالح.' };
  return command(id, (userId) => passTurn(userId, id, turn));
}

export async function forfeitDuelAction(id: string): Promise<DuelActionResult> {
  return command(id, (userId) => forfeitDuel(userId, id));
}

/** Agree (or no longer agree) to publish the finished duel's recap, with or without your recordings. */
export async function setRecapSharingAction(
  id: string,
  publish: boolean,
  includeAudio: boolean,
): Promise<DuelActionResult> {
  const viewer = await getViewer();
  if (!viewer?.profile || !duelId.safeParse(id).success) {
    return { ok: false, message: 'سجّل الدخول أولًا.' };
  }
  if (typeof publish !== 'boolean' || typeof includeAudio !== 'boolean') {
    return { ok: false, message: 'طلب غير صالح.' };
  }
  try {
    await setRecapSharing(viewer.user.id, id, { publish, includeAudio });
  } catch (error) {
    if (!(error instanceof RecapFailure)) throw error;
    return {
      ok: false,
      message: RECAP_ERROR_MESSAGES[error.code],
      view: await getDuelView(id, viewer.user.id),
    };
  }
  revalidatePath(`/duels/${id}/recap`);
  const view = await getDuelView(id, viewer.user.id);
  return view ? { ok: true, view } : { ok: false, message: DUEL_ERROR_MESSAGES.not_found };
}
