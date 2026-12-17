import { z } from 'zod';

export const GROUP_NAME_MIN = 2;
export const GROUP_NAME_MAX = 60;
export const GROUP_DESCRIPTION_MAX = 300;
/** How many groups one reader can found: enough to try ideas, too few to flood the list. */
export const GROUPS_OWNED_MAX = 3;
export const GROUPS_PAGE_SIZE = 30;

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
});
export type NewGroup = z.infer<typeof newGroupSchema>;

export interface GroupSummary {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  /** Whether the viewer belongs to it, and as what. */
  role: 'owner' | 'member' | null;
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
  /** Every visible top-level post ever published into it. */
  postCount: number;
  founder: GroupMemberPreview | null;
}

/** One row of a group's member list. */
export interface GroupMember extends GroupMemberPreview {
  role: 'owner' | 'member';
  joinedAt: Date;
  feminine: boolean;
  viewerFollows: boolean;
}

/** How far back a group's «recent» activity looks, in days. */
export const GROUP_ACTIVE_WINDOW_DAYS = 30;
/** Members shown on the members tab; the rest are counted. */
export const GROUP_MEMBERS_PAGE_SIZE = 60;
/** The longest search the directory accepts. */
export const GROUP_SEARCH_MAX = 60;
