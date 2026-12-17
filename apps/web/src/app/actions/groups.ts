'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { groupSettingsSchema, newGroupSchema } from '@/lib/group-rules';
import {
  createGroup,
  deleteGroup,
  GROUP_ERROR_MESSAGES,
  GroupError,
  joinGroup,
  leaveGroup,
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
  });
  if (!parsed.success) return { message: parsed.error.issues[0]?.message ?? 'تحقّق من المدخلات.' };
  try {
    await updateGroup(viewer.user.id, groupId, parsed.data);
  } catch (error) {
    if (error instanceof GroupError) return { message: GROUP_ERROR_MESSAGES[error.code] };
    throw error;
  }
  revalidatePath(`/groups/${groupId}`);
  revalidatePath('/groups');
  return { saved: true };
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
