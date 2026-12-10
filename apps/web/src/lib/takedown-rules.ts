import { z } from 'zod';
import { SUPPORT_EMAIL } from './site-info';

const MAX_URLS = 20;

export const takedownSchema = z.object({
  claimantName: z.string().trim().min(2, 'اكتب اسمك الكامل.').max(120, 'الاسم طويل جدًا.'),
  claimantEmail: z.email({ message: 'اكتب بريدًا صحيحًا نراسلك عليه.' }).max(254),
  claimantRelationship: z.enum(['owner', 'agent'], { message: 'اختر صفتك.' }),
  workDescription: z
    .string()
    .trim()
    .min(10, 'صف العمل المحمي بما يكفي لنتعرّف عليه.')
    .max(3000, 'الوصف أطول من ٣٠٠٠ حرف.'),
  targetUrls: z
    .string()
    .transform((value) =>
      value
        .split(/\s+/u)
        .map((line) => line.trim())
        .filter(Boolean),
    )
    .pipe(
      z
        .array(
          z.url({ protocol: /^https?$/u, message: 'كل سطر يجب أن يكون رابطًا كاملًا.' }).max(500),
        )
        .min(1, 'أضف رابطًا واحدًا على الأقل للصفحة المعنية.')
        .max(MAX_URLS, `أضف ${MAX_URLS} رابطًا على الأكثر في الطلب الواحد.`),
    ),
  goodFaith: z.literal('on', { message: 'لا نقبل الطلب دون هذا الإقرار.' }),
});

export type TakedownInput = z.input<typeof takedownSchema>;

/** Requests accepted per email address per day. */
export const TAKEDOWNS_PER_EMAIL_PER_DAY = 3;

/**
 * Requests accepted from everyone together per hour. The per-email limit alone
 * does not hold: the form needs no account, so the sender picks the address.
 */
export const TAKEDOWNS_PER_HOUR = 30;

/**
 * Shown when the hourly cap is reached. Since anyone can fill the cap, the message must give a
 * genuine rights-holder another way in: the cap protects the form, it must not be a way to
 * keep a real claim out.
 */
/**
 * Requests one visitor (by trusted IP, where the platform provides one) may send per hour. Well
 * below the global cap, so a single source cannot fill it alone.
 */
export const TAKEDOWNS_PER_IP_PER_HOUR = 5;

export const TAKEDOWN_IP_MESSAGE = `أرسلت طلبات كثيرة في الساعة الأخيرة. أعد المحاولة بعد قليل، أو راسلنا مباشرة على ${SUPPORT_EMAIL}.`;

export const TAKEDOWN_BUSY_MESSAGE = `وصلتنا طلبات كثيرة في الساعة الأخيرة. أعد الإرسال بعد قليل، أو راسلنا مباشرة على ${SUPPORT_EMAIL}.`;
