import { containsArabic } from '@workspace/arabic';
import {
  CLAIMED_POET_MAX,
  HEMISTICH_MAX,
  IMAGE_ALT_MAX,
  POETRY_LINES_MAX,
  POST_BODY_MAX,
} from '@workspace/db/rules';
import { z } from './zod';

/** Collapse whitespace and strip invisible direction marks. */
function clean(value: string): string {
  return value
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu, '')
    .replace(/[^\S\n]+/gu, ' ')
    .trim();
}

const hemistich = z
  .string()
  .transform(clean)
  .pipe(z.string().max(HEMISTICH_MAX, `الشطر أطول من ${HEMISTICH_MAX} حرف.`));

export const poetryLineSchema = z
  .object({ sadr: hemistich, ajuz: hemistich.nullable() })
  .transform((line) => ({ sadr: line.sadr, ajuz: line.ajuz ? line.ajuz : null }));

/** Lines with nothing in them are dropped; at least one line must remain. */
export const poetryLinesSchema = z
  .array(poetryLineSchema)
  .transform((lines) => lines.filter((line) => line.sadr !== '' || line.ajuz))
  .pipe(
    z
      .array(z.object({ sadr: z.string(), ajuz: z.string().nullable() }))
      .min(1, 'اكتب بيتًا واحدًا على الأقل.')
      .max(POETRY_LINES_MAX, `${POETRY_LINES_MAX} بيتًا على الأكثر في المنشور الواحد.`),
  )
  .refine((lines) => lines.every((line) => line.sadr !== ''), 'لكل بيت صدرٌ على الأقل.')
  .refine(
    (lines) => lines.every((line) => containsArabic(line.sadr + (line.ajuz ?? ''))),
    'الشعر هنا بالعربية.',
  );

const optionalProse = z
  .string()
  .transform((value) => value.replace(/\r\n/gu, '\n').trim())
  .pipe(z.string().max(POST_BODY_MAX, `النص أطول من ${POST_BODY_MAX} حرف.`))
  .transform((value) => (value === '' ? null : value));

const optionalPoet = z
  .string()
  .transform(clean)
  .pipe(z.string().max(CLAIMED_POET_MAX, 'اسم الشاعر طويل جدًا.'))
  .transform((value) => (value === '' ? null : value));

/** A recording id (absent or empty means none). */
const optionalRecording = z
  .string()
  .optional()
  .transform((value) => (value ? value : null))
  .pipe(z.uuid().nullable());

const optionalUuid = z
  .string()
  .transform((value) => (value === '' ? null : value))
  .pipe(z.uuid().nullable());

export const postInputSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('verse'),
    /** A verse chosen from the library (its id), or typed lines to be matched. */
    libraryVerseId: optionalUuid,
    lines: poetryLinesSchema.optional(),
    /** The reader confirmed this suggested corpus verse («نعم، هذا هو»). */
    confirmedVerseId: optionalUuid,
    claimedPoet: optionalPoet,
    caption: optionalProse,
    replyToId: optionalUuid,
    /** A recording of the verse: the post becomes a recitation (إلقاء). */
    audioAssetId: optionalRecording,
  }),
  z.object({
    /** A recording of a library poem (إضافة تسجيل): the post is a recitation of that poem. */
    kind: z.literal('poem'),
    libraryPoemId: z.uuid(),
    caption: optionalProse,
    replyToId: optionalUuid,
    audioAssetId: optionalRecording.refine((value) => value !== null, 'سجّل القصيدة أولًا.'),
  }),
  z.object({
    kind: z.literal('original'),
    lines: poetryLinesSchema,
    caption: optionalProse,
    replyToId: optionalUuid,
    audioAssetId: optionalRecording,
  }),
  z.object({
    kind: z.literal('thought'),
    body: optionalProse.refine((value) => value !== null, 'اكتب شيئًا قبل النشر.'),
    replyToId: optionalUuid,
  }),
]);

export type PostInput = z.output<typeof postInputSchema>;

/** Pictures one post may carry. */
export const POST_IMAGES_PER_POST = 4;

const imageIdsSchema = z
  .array(z.uuid())
  .max(POST_IMAGES_PER_POST, `أرفق ${POST_IMAGES_PER_POST} صور على الأكثر.`)
  .refine((ids) => new Set(ids).size === ids.length, 'الصورة نفسها مرفقة مرتين.');

/**
 * The pictures a form sends (`imageId`, once per picture, in display order).
 * Empty entries are ignored; anything else must be a valid, distinct id.
 */
export function parseImageIds(
  values: readonly unknown[],
): { ok: true; ids: string[] } | { ok: false; message: string } {
  const ids = values.filter((value): value is string => typeof value === 'string' && value !== '');
  const parsed = imageIdsSchema.safeParse(ids);
  return parsed.success
    ? { ok: true, ids: parsed.data }
    : { ok: false, message: parsed.error.issues[0]?.message ?? 'تعذّرت قراءة الصور.' };
}

/**
 * A picture's description (alt text) as a form sends it (`imageAlt:<id>`): cleaned,
 * null when empty, and refused past {@link IMAGE_ALT_MAX} characters.
 */
export function parseImageAlt(
  value: unknown,
): { ok: true; alt: string | null } | { ok: false; message: string } {
  const alt = typeof value === 'string' ? clean(value) : '';
  if ([...alt].length > IMAGE_ALT_MAX) {
    return { ok: false, message: `وصف الصورة أطول من ${IMAGE_ALT_MAX} حرف.` };
  }
  return { ok: true, alt: alt || null };
}

/** The descriptions of a post's pictures, keyed by picture id. */
export function parseImageAlts(
  ids: readonly string[],
  read: (name: string) => unknown,
): { ok: true; alts: Map<string, string | null> } | { ok: false; message: string } {
  const alts = new Map<string, string | null>();
  for (const id of ids) {
    const parsed = parseImageAlt(read(`imageAlt:${id}`));
    if (!parsed.ok) return parsed;
    alts.set(id, parsed.alt);
  }
  return { ok: true, alts };
}

/** Posts (including replies) one reader may publish per hour. */
export const POSTS_PER_HOUR = 20;
/** Follows one reader may make per day. */
export const FOLLOWS_PER_DAY = 200;
