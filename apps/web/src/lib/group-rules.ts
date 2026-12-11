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
