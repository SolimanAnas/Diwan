import { z } from './zod';

export const GROUP_NAME_MIN = 2;
export const GROUP_NAME_MAX = 60;
export const GROUP_DESCRIPTION_MAX = 300;
/** How many groups one reader can found: enough to try ideas, too few to flood the list. */
export const GROUPS_OWNED_MAX = 3;
export const GROUPS_PAGE_SIZE = 30;

/** What a group can be about, in the directory's order, with its Arabic label. */
export const GROUP_CATEGORIES = [
  { key: 'poet', label: 'شاعر بعينه' },
  { key: 'era', label: 'عصور الشعر' },
  { key: 'meter', label: 'البحور والعروض' },
  { key: 'theme', label: 'أغراض الشعر' },
  { key: 'region', label: 'بلدان وأقاليم' },
  { key: 'learning', label: 'حلقات تعلّم' },
  { key: 'general', label: 'مجالس عامة' },
] as const;
export type GroupCategory = (typeof GROUP_CATEGORIES)[number]['key'];
const CATEGORY_KEYS = GROUP_CATEGORIES.map((c) => c.key) as [GroupCategory, ...GroupCategory[]];

export function isGroupCategory(value: unknown): value is GroupCategory {
  return typeof value === 'string' && (CATEGORY_KEYS as string[]).includes(value);
}

export function groupCategoryLabel(category: GroupCategory | null): string | null {
  return GROUP_CATEGORIES.find((c) => c.key === category)?.label ?? null;
}

/** A form's category field: empty means none picked. */
const categoryField = z
  .string()
  .transform((value) => value.trim())
  .refine((value) => value === '' || isGroupCategory(value), 'اختر تصنيفًا من القائمة.')
  .transform((value) => (value === '' ? null : (value as GroupCategory)));

export const GROUP_RULES_MAX = 8;
export const GROUP_RULE_TITLE_MAX = 60;
export const GROUP_RULE_BODY_MAX = 240;

export interface GroupRule {
  title: string;
  body: string;
}

/** How every group asks its members to behave, until its founder writes its own rules. */
export const HOUSE_RULES: readonly GroupRule[] = [
  {
    title: 'انسب الشعر إلى قائله',
    body: 'اذكر الشاعر حين تنشر بيتًا لغيرك، ونبّه إن كنت غير متأكد من نسبته.',
  },
  { title: 'الأدب في الحوار', body: 'اختلف مع الرأي لا مع صاحبه، ولا مكان للسخرية أو الإساءة.' },
  {
    title: 'ابقَ في موضوع الحلقة',
    body: 'انشر ما يناسب المجموعة، ولا إعلانات ولا روابط دعائية.',
  },
];

export const groupRulesSchema = z
  .array(
    z.object({
      title: z
        .string()
        .transform((value) => value.trim().replace(/\s+/gu, ' '))
        .pipe(
          z
            .string()
            .min(2, 'عنوان القاعدة حرفان على الأقل.')
            .max(GROUP_RULE_TITLE_MAX, `عنوان القاعدة أطول من ${GROUP_RULE_TITLE_MAX} حرفًا.`),
        ),
      body: z
        .string()
        .transform((value) => value.trim())
        .pipe(
          z.string().max(GROUP_RULE_BODY_MAX, `شرح القاعدة أطول من ${GROUP_RULE_BODY_MAX} حرف.`),
        ),
    }),
  )
  .max(GROUP_RULES_MAX, `للمجموعة ${GROUP_RULES_MAX} قواعد على الأكثر.`);

export const newGroupSchema = z.object({
  name: z
    .string()
    .transform((value) => value.trim().replace(/\s+/gu, ' '))
    .pipe(
      z
        .string()
        .min(GROUP_NAME_MIN, `اسم المجموعة حرفان على الأقل.`)
        .max(GROUP_NAME_MAX, `اسم المجموعة أطول من ${GROUP_NAME_MAX} حرفًا.`),
    ),
  description: z
    .string()
    .transform((value) => value.trim())
    .pipe(z.string().max(GROUP_DESCRIPTION_MAX, `الوصف أطول من ${GROUP_DESCRIPTION_MAX} حرف.`))
    .transform((value) => (value === '' ? null : value)),
  category: categoryField,
});
export type NewGroup = z.infer<typeof newGroupSchema>;

/**
 * Who can read a group. Open: anyone reads it and joins with one tap. Private: anyone finds
 * it in the directory, but only members read its posts and see who is in it; others ask to
 * join, are invited, or follow an invite link.
 */
export type GroupVisibility = 'open' | 'private';

/** How long members have between hearing that a private group will open and it opening. */
export const GROUP_OPENING_NOTICE_HOURS = 24;

export function isGroupVisibility(value: unknown): value is GroupVisibility {
  return value === 'open' || value === 'private';
}

/** What a founder can change after founding: the same fields plus the group's own rules. */
export const groupSettingsSchema = newGroupSchema.extend({
  /** Empty means «use the house rules». */
  rules: groupRulesSchema.transform((rules) => (rules.length === 0 ? null : rules)),
  visibility: z.enum(['open', 'private'], 'اختر من يقرأ المجموعة.'),
});
export type GroupSettings = z.infer<typeof groupSettingsSchema>;

/** Who runs a group: its founder, then admins and moderators the founder appoints. */
export type GroupRole = 'owner' | 'admin' | 'moderator' | 'member';

const ROLE_RANK: Record<GroupRole, number> = { owner: 3, admin: 2, moderator: 1, member: 0 };

/** A role's name on a badge; `feminine` for a woman's own row. */
export function groupRoleLabel(role: GroupRole, feminine = false): string {
  switch (role) {
    case 'owner':
      return feminine ? 'مؤسّستها' : 'مؤسّسها';
    case 'admin':
      return feminine ? 'مشرفة' : 'مشرف';
    case 'moderator':
      return feminine ? 'منسّقة' : 'منسّق';
    default:
      return feminine ? 'عضوة' : 'عضو';
  }
}

/** Whether a role helps run the group: removes and bans members, takes posts out. */
export function canModerateGroup(role: GroupRole | null): boolean {
  return role !== null && ROLE_RANK[role] >= ROLE_RANK.moderator;
}

/** Whether a role may pin posts to the top of the group. */
export function canPinGroupPosts(role: GroupRole | null): boolean {
  return role !== null && ROLE_RANK[role] >= ROLE_RANK.admin;
}

/** Whether a role may make, renew or switch off the group's invite link. */
export function canManageGroupInvites(role: GroupRole | null): boolean {
  return role !== null && ROLE_RANK[role] >= ROLE_RANK.admin;
}

/** Whether `actor` may remove or ban `target`: only someone they outrank; never the founder. */
export function canActOnMember(actor: GroupRole | null, target: GroupRole): boolean {
  return canModerateGroup(actor) && ROLE_RANK[actor!] > ROLE_RANK[target];
}

/**
 * The roles `actor` may give `target`. The founder appoints admins and moderators; admins
 * appoint moderators; moderators appoint no one.
 */
export function assignableGroupRoles(actor: GroupRole | null, target: GroupRole): GroupRole[] {
  if (!canActOnMember(actor, target)) return [];
  const offered: GroupRole[] =
    actor === 'owner'
      ? ['admin', 'moderator', 'member']
      : actor === 'admin'
        ? ['moderator', 'member']
        : [];
  return offered.filter((role) => role !== target);
}

/** The most posts a group keeps pinned at its top. */
export const GROUP_PINS_MAX = 3;

/** What a group's managers may do to a post shown in that group. */
export interface GroupPostTools {
  groupId: string;
  canPin: boolean;
  canTakeOut: boolean;
  pinnedIds: string[];
}

/** A reader waiting to join a private group, as its managers see them. */
export interface GroupJoinRequest extends GroupMemberPreview {
  requestedAt: Date;
}

/** An invite link's code: letters and digits only. */
export const GROUP_INVITE_CODE_RE = /^[A-Za-z0-9]{8,32}$/u;

/** The page an invite link opens. */
export function groupInvitePath(groupId: string, code: string): string {
  return `/groups/${groupId}/join?code=${encodeURIComponent(code)}`;
}

/** A reader barred from a group, as its managers see them. */
export interface GroupBan extends GroupMemberPreview {
  bannedAt: Date;
}

export interface GroupSummary {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  /** Whether the viewer belongs to it, and as what. */
  role: GroupRole | null;
  category: GroupCategory | null;
  /** The uploaded icon, or null for the lettered mark. */
  iconUrl: string | null;
  visibility: GroupVisibility;
}

/** Enough of a member to show their picture and name. */
export interface GroupMemberPreview {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
}

/** A group as the directory shows it: who is in it and whether people are talking. */
export interface GroupCard extends GroupSummary {
  /** Top-level posts in the last month. */
  recentPosts: number;
  /** A few members' pictures, those with one first. */
  previewMembers: GroupMemberPreview[];
}

/** A group's own page: the card plus its history and founder. */
export interface GroupDetail extends GroupCard {
  createdAt: Date;
  /** The uploaded cover band, or null for the patterned one. */
  coverUrl: string | null;
  /** The founder's rules, or null when the group follows the house rules. */
  rules: GroupRule[] | null;
  /** Every visible top-level post ever published into it. */
  postCount: number;
  founder: GroupMemberPreview | null;
  /** For members of a private group whose opening is announced: when it may happen. */
  opensFrom: Date | null;
  /** The viewer asked to join this private group and is waiting. */
  viewerRequested: boolean;
  /** A manager invited the viewer; they can accept or decline. */
  viewerInvited: boolean;
  /** The viewer is a member who asked to hear about each new post. */
  viewerNotifyPosts: boolean;
  /** The viewer keeps this group's posts out of their مجلس. */
  viewerMuted: boolean;
}

/** A group the reader muted, for the list in settings. */
export interface MutedGroup {
  id: string;
  name: string;
  iconUrl: string | null;
}

/** One row of a group's member list. */
export interface GroupMember extends GroupMemberPreview {
  role: GroupRole;
  joinedAt: Date;
  feminine: boolean;
  viewerFollows: boolean;
}

/** How far back a group's «recent» activity looks, in days. */
export const GROUP_ACTIVE_WINDOW_DAYS = 30;
/** Members shown on the members tab; the rest are counted. */
export const GROUP_MEMBERS_PAGE_SIZE = 60;
/** The largest picture a group accepts, after the browser shrinks it. */
export const GROUP_IMAGE_MAX_BYTES = 650_000;

export function groupImageUrl(
  groupId: string,
  kind: 'cover' | 'icon',
  updatedAt: Date | string | null,
): string | null {
  if (!updatedAt) return null;
  return `/api/group-images/${groupId}/${kind}?v=${new Date(updatedAt).getTime()}`;
}

/** The longest search the directory accepts. */
export const GROUP_SEARCH_MAX = 60;
