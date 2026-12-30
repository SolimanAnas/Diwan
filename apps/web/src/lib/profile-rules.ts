import { BIO_MAX, DISPLAY_NAME_MAX, HANDLE_PATTERN } from '@workspace/db/rules';
import { z } from './zod';

/**
 * Handles that would collide with routes, impersonate staff, or confuse users.
 * Compared after lowercasing.
 */
export const RESERVED_HANDLES: ReadonlySet<string> = new Set([
  'admin',
  'administrator',
  'api',
  'app',
  'auth',
  'duel',
  'duels',
  'help',
  'library',
  'login',
  'logout',
  'mod',
  'moderator',
  'onboarding',
  'poet',
  'poets',
  'root',
  'settings',
  'sign_in',
  'sign_out',
  'signin',
  'signout',
  'staff',
  'support',
  'system',
  'team',
  'verse',
  'verses',
]);

const HANDLE_RE = new RegExp(HANDLE_PATTERN, 'u');

export const handleSchema = z
  .string()
  .trim()
  .transform((value) => value.toLowerCase())
  .pipe(
    z
      .string()
      .min(3, 'المعرّف من ٣ إلى ٢٠ حرفًا.')
      .max(20, 'المعرّف من ٣ إلى ٢٠ حرفًا.')
      .regex(HANDLE_RE, 'استخدم حروفًا لاتينية صغيرة وأرقامًا وشرطة سفلية (_) فقط.')
      .refine((value) => !RESERVED_HANDLES.has(value), 'هذا المعرّف محجوز. اختر غيره.'),
  );

/** Collapse runs of whitespace and strip invisible direction marks from names. */
function cleanName(value: string): string {
  return value
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();
}

export const displayNameSchema = z
  .string()
  .transform(cleanName)
  .pipe(
    z
      .string()
      .min(1, 'اكتب اسمًا يظهر للآخرين.')
      .max(DISPLAY_NAME_MAX, `الاسم أطول من ${DISPLAY_NAME_MAX} حرفًا.`),
  );

export const bioSchema = z
  .string()
  .transform((value) => value.replace(/\r\n/gu, '\n').trim())
  .pipe(z.string().max(BIO_MAX, `النبذة أطول من ${BIO_MAX} حرفًا.`))
  .transform((value) => (value === '' ? null : value));

export const createProfileSchema = z.object({
  handle: handleSchema,
  displayName: displayNameSchema,
});

export const GENDERS = ['male', 'female'] as const;
export const DUEL_OPPONENT_GENDERS = ['any', 'male', 'female'] as const;
export type GenderValue = (typeof GENDERS)[number];
export type DuelOpponentGender = (typeof DUEL_OPPONENT_GENDERS)[number];

export const updateProfileSchema = z.object({
  displayName: displayNameSchema,
  bio: bioSchema,
  /** Empty: not said. */
  gender: z.preprocess((value) => (value === '' ? null : value), z.enum(GENDERS).nullable()),
  duelOpponentGender: z.enum(DUEL_OPPONENT_GENDERS),
});

export { BIO_MAX, DISPLAY_NAME_MAX };
