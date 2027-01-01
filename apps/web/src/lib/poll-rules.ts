import { z } from './zod';
import { POST_BODY_MAX } from '@workspace/db/rules';

export const POLL_OPTIONS_MIN = 2;
export const POLL_OPTIONS_MAX = 6;
export const POLL_OPTION_MAX = 200;
export const POLL_QUESTION_MAX = Math.min(POST_BODY_MAX, 300);
export const POLLS_PER_DAY = 5;

/** How long voting stays open (a poll can also be left open). */
export const POLL_DURATIONS = ['1d', '3d', '7d', 'open'] as const;
export type PollDuration = (typeof POLL_DURATIONS)[number];
export const POLL_DURATION_LABELS: Record<PollDuration, string> = {
  '1d': 'يوم',
  '3d': '٣ أيام',
  '7d': 'أسبوع',
  open: 'مفتوح',
};
export const POLL_DURATION_MS: Record<PollDuration, number | null> = {
  '1d': 86_400_000,
  '3d': 3 * 86_400_000,
  '7d': 7 * 86_400_000,
  open: null,
};

const text = (max: number, empty: string, long: string) =>
  z
    .string()
    .transform((value) => value.replace(/\s+/gu, ' ').trim())
    .pipe(z.string().min(1, empty).max(max, long));

export const newPollSchema = z.object({
  question: text(
    POLL_QUESTION_MAX,
    'اكتب سؤال الاستطلاع.',
    `السؤال أطول من ${POLL_QUESTION_MAX} حرفًا.`,
  ),
  options: z
    .array(text(POLL_OPTION_MAX, 'اكتب نص الخيار.', `الخيار أطول من ${POLL_OPTION_MAX} حرفًا.`))
    .min(POLL_OPTIONS_MIN, 'أضف خيارين على الأقل.')
    .max(POLL_OPTIONS_MAX, `الحد الأقصى ${POLL_OPTIONS_MAX} خيارات.`)
    .refine((list) => new Set(list).size === list.length, 'الخيارات يجب أن تكون مختلفة.'),
  duration: z.enum(POLL_DURATIONS),
});
export type NewPoll = z.infer<typeof newPollSchema>;

/** A poll as a reader sees it. Counts are withheld until the reader may see the result. */
export interface PollView {
  options: { id: string; label: string; votes: number | null }[];
  total: number | null;
  myOptionId: string | null;
  closesAt: string | null;
  closed: boolean;
}
