'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import {
  GROUP_INVITE_CODE_RE,
  groupSettingsSchema,
  newGroupSchema,
  type GroupRole,
} from '@/lib/group-rules';
import {
  announceOpening,
  answerJoinRequest,
  cancelJoinRequest,
  cancelOpening,
  completeOpening,
  createGroup,
  declineInvite,
  deleteGroup,
  GROUP_ERROR_MESSAGES,
  GroupError,
  inviteToGroup,
  joinGroup,
  leaveGroup,
  removeMember,
  requestToJoin,
  setGroupInviteLink,
  setGroupMuted,
  setGroupPostAlerts,
  setGroupPin,
  setMemberRole,
  takePostOutOfGroup,
  unbanMember,
  updateGroup,
} from '@/lib/groups';
import { ACTION_LIMIT_MESSAGE, withinActionLimit } from '@/lib/action-limits';
import { getViewer } from '@/lib/viewer';

export interface NewGroupState {
  message?: string;
}

/** Found a group, then open it. */
export async function createGroupAction(
  _previous: NewGroupState,
  formData: FormData,
): Promise<NewGroupState> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { message: 'سجّل الدخول وأكمل ملفك لتؤسس مجموعة.' };
  const parsed = newGroupSchema.safeParse({
    name: String(formData.get('name') ?? ''),
    description: String(formData.get('description') ?? ''),
    category: String(formData.get('category') ?? ''),
  });
  if (!parsed.success) return { message: parsed.error.issues[0]?.message ?? 'تحقّق من المدخلات.' };
  let id: string;
  try {
    id = await createGroup(viewer.user.id, parsed.data);
  } catch (error) {
    if (error instanceof GroupError) return { message: GROUP_ERROR_MESSAGES[error.code] };
    throw error;
  }
  revalidatePath('/groups');
  redirect(`/groups/${id}`);
}

export type MembershipResult = { ok: true } | { ok: false; message: string };

/** Join or leave a group. */
export async function setMembershipAction(
  groupId: string,
  member: boolean,
): Promise<MembershipResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول لتنضم.' };
  if (!z.uuid().safeParse(groupId).success)
    return { ok: false, message: GROUP_ERROR_MESSAGES.not_found };
  if (member && !(await withinActionLimit(viewer.user.id, 'joinGroup'))) {
    return { ok: false, message: ACTION_LIMIT_MESSAGE };
  }
  try {
    if (member) await joinGroup(viewer.user.id, groupId);
    else await leaveGroup(viewer.user.id, groupId);
  } catch (error) {
    if (error instanceof GroupError)
      return { ok: false, message: GROUP_ERROR_MESSAGES[error.code] };
    throw error;
  }
  revalidatePath(`/groups/${groupId}`);
  revalidatePath('/groups');
  return { ok: true };
}

export interface GroupSettingsState {
  message?: string;
  saved?: boolean;
}

/** The rules a settings form sends: parallel lists of titles and bodies, blank rows dropped. */
function rulesFrom(formData: FormData): { title: string; body: string }[] {
  const titles = formData.getAll('ruleTitle').map(String);
  const bodies = formData.getAll('ruleBody').map(String);
  return titles
    .map((title, index) => ({ title, body: bodies[index] ?? '' }))
    .filter((rule) => rule.title.trim() !== '' || rule.body.trim() !== '');
}

/** The founder saves the group's name, description, category and rules. */
export async function updateGroupAction(
  groupId: string,
  _previous: GroupSettingsState,
  formData: FormData,
): Promise<GroupSettingsState> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { message: 'سجّل الدخول أولًا.' };
  if (!z.uuid().safeParse(groupId).success) return { message: GROUP_ERROR_MESSAGES.not_found };
  if (!(await withinActionLimit(viewer.user.id, 'editGroup'))) {
    return { message: ACTION_LIMIT_MESSAGE };
  }
  const parsed = groupSettingsSchema.safeParse({
    name: String(formData.get('name') ?? ''),
    description: String(formData.get('description') ?? ''),
    category: String(formData.get('category') ?? ''),
    rules: rulesFrom(formData),
    visibility: String(formData.get('visibility') ?? 'open'),
  });
  if (!parsed.success) return { message: parsed.error.issues[0]?.message ?? 'تحقّق من المدخلات.' };
  try {
    await updateGroup(viewer.user.id, groupId, parsed.data);
  } catch (error) {
    if (error instanceof GroupError) return { message: GROUP_ERROR_MESSAGES[error.code] };
    throw error;
  }
  revalidatePath(`/groups/${groupId}`);
  revalidatePath(`/groups/${groupId}/settings`);
  revalidatePath('/groups');
  return { saved: true };
}

const OPENING_STEPS = {
  announce: announceOpening,
  cancel: cancelOpening,
  complete: completeOpening,
} as const;
export type OpeningStep = keyof typeof OPENING_STEPS;

/** The founder announces that a private group will open, takes that back, or opens it. */
export async function groupOpeningAction(
  groupId: string,
  step: OpeningStep,
): Promise<MembershipResult> {
  if (!Object.hasOwn(OPENING_STEPS, step)) return { ok: false, message: 'تحقّق من المدخلات.' };
  const result = await manage(groupId, (actorId) => OPENING_STEPS[step](actorId, groupId));
  if (result.ok) {
    revalidatePath(`/groups/${groupId}/settings`);
    if (step === 'complete') revalidatePath('/groups');
  }
  return result;
}

/** The founder deletes the group after typing its name, then lands on the directory. */
export async function deleteGroupAction(
  groupId: string,
  _previous: GroupSettingsState,
  formData: FormData,
): Promise<GroupSettingsState> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { message: 'سجّل الدخول أولًا.' };
  if (!z.uuid().safeParse(groupId).success) return { message: GROUP_ERROR_MESSAGES.not_found };
  try {
    await deleteGroup(viewer.user.id, groupId, String(formData.get('confirmName') ?? ''));
  } catch (error) {
    if (error instanceof GroupError) return { message: GROUP_ERROR_MESSAGES[error.code] };
    throw error;
  }
  revalidatePath('/groups');
  revalidatePath('/feed');
  redirect('/groups?tab=mine&deleted=1');
}

const groupTargetSchema = z.object({ groupId: z.uuid(), targetId: z.string().min(1).max(100) });
const roleSchema = z.enum(['admin', 'moderator', 'member']);

/** Runs one group management step for the signed-in reader, within the hourly limit. */
async function manage(
  groupId: string,
  step: (actorId: string) => Promise<void>,
): Promise<MembershipResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول أولًا.' };
  if (!z.uuid().safeParse(groupId).success) {
    return { ok: false, message: GROUP_ERROR_MESSAGES.not_found };
  }
  if (!(await withinActionLimit(viewer.user.id, 'moderateGroup'))) {
    return { ok: false, message: ACTION_LIMIT_MESSAGE };
  }
  try {
    await step(viewer.user.id);
  } catch (error) {
    if (error instanceof GroupError) {
      return { ok: false, message: GROUP_ERROR_MESSAGES[error.code] };
    }
    throw error;
  }
  revalidatePath(`/groups/${groupId}`);
  return { ok: true };
}

/** Make a member an admin, a moderator or a plain member again. */
export async function setMemberRoleAction(
  groupId: string,
  targetId: string,
  role: GroupRole,
): Promise<MembershipResult> {
  const parsed = groupTargetSchema.safeParse({ groupId, targetId });
  const parsedRole = roleSchema.safeParse(role);
  if (!parsed.success || !parsedRole.success) {
    return { ok: false, message: 'تحقّق من المدخلات.' };
  }
  return manage(groupId, (actorId) => setMemberRole(actorId, groupId, targetId, parsedRole.data));
}

/** Take a member out of the group, and with `ban` keep them out. */
export async function removeMemberAction(
  groupId: string,
  targetId: string,
  ban: boolean,
): Promise<MembershipResult> {
  if (!groupTargetSchema.safeParse({ groupId, targetId }).success) {
    return { ok: false, message: 'تحقّق من المدخلات.' };
  }
  const result = await manage(groupId, (actorId) =>
    removeMember(actorId, groupId, targetId, { ban: ban === true }),
  );
  if (result.ok) revalidatePath('/groups');
  return result;
}

/** Lift a ban. */
export async function unbanMemberAction(
  groupId: string,
  targetId: string,
): Promise<MembershipResult> {
  if (!groupTargetSchema.safeParse({ groupId, targetId }).success) {
    return { ok: false, message: 'تحقّق من المدخلات.' };
  }
  return manage(groupId, (actorId) => unbanMember(actorId, groupId, targetId));
}

/** Pin a post to the top of the group, or unpin it. */
export async function setGroupPinAction(
  groupId: string,
  postId: string,
  pinned: boolean,
): Promise<MembershipResult> {
  if (!z.uuid().safeParse(postId).success) {
    return { ok: false, message: GROUP_ERROR_MESSAGES.post_not_in_group };
  }
  return manage(groupId, (actorId) => setGroupPin(actorId, groupId, postId, pinned === true));
}

/** Take a post out of the group; it stays in the majlis. */
export async function takePostOutOfGroupAction(
  groupId: string,
  postId: string,
): Promise<MembershipResult> {
  if (!z.uuid().safeParse(postId).success) {
    return { ok: false, message: GROUP_ERROR_MESSAGES.post_not_in_group };
  }
  const result = await manage(groupId, (actorId) => takePostOutOfGroup(actorId, groupId, postId));
  if (result.ok) revalidatePath(`/posts/${postId}`);
  return result;
}

/** Join a private group through its invite link. */
export async function joinWithInviteAction(
  groupId: string,
  code: string,
): Promise<MembershipResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول لتنضم.' };
  if (!z.uuid().safeParse(groupId).success || !GROUP_INVITE_CODE_RE.test(code)) {
    return { ok: false, message: GROUP_ERROR_MESSAGES.invite_invalid };
  }
  if (!(await withinActionLimit(viewer.user.id, 'joinGroup'))) {
    return { ok: false, message: ACTION_LIMIT_MESSAGE };
  }
  try {
    await joinGroup(viewer.user.id, groupId, { code });
  } catch (error) {
    if (error instanceof GroupError) {
      return { ok: false, message: GROUP_ERROR_MESSAGES[error.code] };
    }
    throw error;
  }
  revalidatePath(`/groups/${groupId}`);
  revalidatePath('/groups');
  return { ok: true };
}

export type JoinRequestResult = { ok: true; joined: boolean } | { ok: false; message: string };

/** Ask to join a private group, or withdraw the request. */
export async function setJoinRequestAction(
  groupId: string,
  requested: boolean,
): Promise<JoinRequestResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول لتطلب الانضمام.' };
  if (!z.uuid().safeParse(groupId).success) {
    return { ok: false, message: GROUP_ERROR_MESSAGES.not_found };
  }
  if (!(await withinActionLimit(viewer.user.id, 'joinGroup'))) {
    return { ok: false, message: ACTION_LIMIT_MESSAGE };
  }
  let joined = false;
  try {
    if (requested) joined = (await requestToJoin(viewer.user.id, groupId)) === 'joined';
    else await cancelJoinRequest(viewer.user.id, groupId);
  } catch (error) {
    if (error instanceof GroupError) {
      return { ok: false, message: GROUP_ERROR_MESSAGES[error.code] };
    }
    throw error;
  }
  revalidatePath(`/groups/${groupId}`);
  if (joined) revalidatePath('/groups');
  return { ok: true, joined };
}

/** Turn down an invite to a group. */
export async function declineInviteAction(groupId: string): Promise<MembershipResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول أولًا.' };
  if (!z.uuid().safeParse(groupId).success) {
    return { ok: false, message: GROUP_ERROR_MESSAGES.not_found };
  }
  await declineInvite(viewer.user.id, groupId);
  revalidatePath(`/groups/${groupId}`);
  return { ok: true };
}

/** A manager lets a reader in, or turns their request down. */
export async function answerJoinRequestAction(
  groupId: string,
  targetId: string,
  approve: boolean,
): Promise<MembershipResult> {
  if (!groupTargetSchema.safeParse({ groupId, targetId }).success) {
    return { ok: false, message: 'تحقّق من المدخلات.' };
  }
  return manage(groupId, (actorId) =>
    answerJoinRequest(actorId, groupId, targetId, approve === true),
  );
}

export interface InviteState {
  message?: string;
  sent?: string;
}

/** A manager invites a reader by their handle. */
export async function inviteToGroupAction(
  groupId: string,
  _previous: InviteState,
  formData: FormData,
): Promise<InviteState> {
  const handle = String(formData.get('handle') ?? '').slice(0, 40);
  if (!handle.trim()) return { message: 'اكتب معرّف القارئ الذي تدعوه.' };
  let outcome = 'invited' as 'invited' | 'joined';
  const result = await manage(groupId, async (actorId) => {
    outcome = await inviteToGroup(actorId, groupId, handle);
  });
  if (!result.ok) return { message: result.message };
  const name = handle.trim().replace(/^@/u, '');
  return {
    sent:
      outcome === 'joined'
        ? `كان @${name} قد طلب الانضمام، فصار عضوًا.`
        : `أُرسلت الدعوة إلى @${name}.`,
  };
}

export type InviteLinkResult = { ok: true; code: string | null } | { ok: false; message: string };

/** The founder or an admin makes a new invite link, or switches it off. */
export async function setInviteLinkAction(groupId: string, on: boolean): Promise<InviteLinkResult> {
  let code: string | null = null;
  const result = await manage(groupId, async (actorId) => {
    code = await setGroupInviteLink(actorId, groupId, on === true);
  });
  return result.ok ? { ok: true, code } : result;
}

/** A member turns alerts for the group's new posts on or off. */
export async function setGroupPostAlertsAction(
  groupId: string,
  on: boolean,
): Promise<MembershipResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول أولًا.' };
  if (!z.uuid().safeParse(groupId).success) {
    return { ok: false, message: GROUP_ERROR_MESSAGES.not_found };
  }
  try {
    await setGroupPostAlerts(viewer.user.id, groupId, on);
  } catch (error) {
    if (error instanceof GroupError) {
      return { ok: false, message: GROUP_ERROR_MESSAGES[error.code] };
    }
    throw error;
  }
  revalidatePath(`/groups/${groupId}`);
  return { ok: true };
}

/** A reader keeps a group's posts out of their مجلس, or lets them back in. */
export async function setGroupMutedAction(groupId: string, on: boolean): Promise<MembershipResult> {
  const viewer = await getViewer();
  if (!viewer?.profile) return { ok: false, message: 'سجّل الدخول أولًا.' };
  if (!z.uuid().safeParse(groupId).success) {
    return { ok: false, message: GROUP_ERROR_MESSAGES.not_found };
  }
  try {
    await setGroupMuted(viewer.user.id, groupId, on);
  } catch (error) {
    if (error instanceof GroupError) {
      return { ok: false, message: GROUP_ERROR_MESSAGES[error.code] };
    }
    throw error;
  }
  revalidatePath(`/groups/${groupId}`);
  revalidatePath('/feed');
  revalidatePath('/settings');
  return { ok: true };
}
