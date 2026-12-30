import { z } from './zod';

/** Reasons a reader can give when reporting a verse or poem. */
export const CORPUS_REPORT_REASONS = [
  {
    value: 'wrong_attribution',
    label: 'النسبة خطأ',
    hint: 'البيت أو القصيدة لشاعر آخر، أو النسبة مختلف فيها.',
  },
  {
    value: 'wrong_text',
    label: 'خطأ في اللفظ أو التشكيل',
    hint: 'كلمة مختلفة، أو حرف ناقص، أو ضبط غير صحيح.',
  },
  {
    value: 'wrong_metadata',
    label: 'خطأ في البيانات',
    hint: 'البحر أو القافية أو العصر أو العنوان أو ترتيب البيت.',
  },
  { value: 'copyright', label: 'نص محمي بحقوق', hint: 'لصاحب الحق: نشره هنا دون إذن.' },
  { value: 'other', label: 'غير ذلك', hint: 'صف المشكلة في التفاصيل.' },
] as const;

export type CorpusReportReason = (typeof CORPUS_REPORT_REASONS)[number]['value'];

const optionalText = (max: number, message: string) =>
  z
    .string()
    .transform((value) => value.replace(/\r\n/gu, '\n').trim())
    .pipe(z.string().max(max, message))
    .transform((value) => (value === '' ? null : value));

export const corpusReportSchema = z
  .object({
    targetType: z.enum(['verse', 'poem']),
    targetId: z.uuid(),
    reason: z.enum(
      CORPUS_REPORT_REASONS.map((r) => r.value) as [CorpusReportReason, ...CorpusReportReason[]],
      {
        message: 'اختر سبب البلاغ.',
      },
    ),
    details: optionalText(2000, 'التفاصيل أطول من ٢٠٠٠ حرف.'),
    suggestedCorrection: optionalText(1000, 'التصحيح المقترح أطول من ١٠٠٠ حرف.'),
    referenceUrl: z
      .string()
      .trim()
      .transform((value) => (value === '' ? null : value))
      .pipe(
        z
          .url({ protocol: /^https$/u, message: 'اكتب رابطًا كاملًا يبدأ بـ https://' })
          .max(500, 'الرابط طويل جدًا.')
          .nullable(),
      ),
  })
  .superRefine((value, ctx) => {
    if (value.reason === 'other' && !value.details) {
      ctx.addIssue({ code: 'custom', path: ['details'], message: 'صف المشكلة في التفاصيل.' });
    }
  });

export type CorpusReportInput = z.input<typeof corpusReportSchema>;

/** How many reports one reader may file per hour. */
export const REPORTS_PER_HOUR = 10;

/** Reasons for reporting a post or a profile. */
export const SOCIAL_REPORT_REASONS = [
  { value: 'harassment', label: 'إساءة أو تحرّش', hint: 'هجوم على شخص، أو تهديد، أو إهانة.' },
  { value: 'spam', label: 'إزعاج أو ترويج', hint: 'تكرار، أو إعلانات، أو روابط مريبة.' },
  { value: 'inappropriate', label: 'محتوى غير لائق', hint: 'ما لا يليق بمجلس أدبي.' },
  {
    value: 'wrong_attribution',
    label: 'نسبة خاطئة',
    hint: 'نُسب البيت إلى غير قائله، أو نشر صاحبه شعر غيره على أنه له.',
  },
  { value: 'copyright', label: 'نص محمي بحقوق', hint: 'لصاحب الحق: نُشر دون إذن.' },
  { value: 'other', label: 'غير ذلك', hint: 'صف المشكلة في التفاصيل.' },
] as const;

export type SocialReportReason = (typeof SOCIAL_REPORT_REASONS)[number]['value'];

export const socialReportSchema = z
  .object({
    targetType: z.enum(['post', 'profile']),
    targetId: z.string().min(1).max(64),
    reason: z.enum(
      SOCIAL_REPORT_REASONS.map((r) => r.value) as [SocialReportReason, ...SocialReportReason[]],
      { message: 'اختر سبب البلاغ.' },
    ),
    details: optionalText(2000, 'التفاصيل أطول من ٢٠٠٠ حرف.'),
  })
  .superRefine((value, ctx) => {
    if (value.targetType === 'post' && !z.uuid().safeParse(value.targetId).success) {
      ctx.addIssue({ code: 'custom', path: ['targetId'], message: 'منشور غير صالح.' });
    }
    if (value.reason === 'other' && !value.details) {
      ctx.addIssue({ code: 'custom', path: ['details'], message: 'صف المشكلة في التفاصيل.' });
    }
  });
