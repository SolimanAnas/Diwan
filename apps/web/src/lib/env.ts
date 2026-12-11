import 'server-only';
import { z } from 'zod';

const optional = z
  .string()
  .trim()
  .transform((value) => (value === '' ? undefined : value))
  .optional();

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    APP_URL: z.url('APP_URL must be the public origin, e.g. http://localhost:3000'),
    BETTER_AUTH_SECRET: z
      .string()
      .min(32, 'BETTER_AUTH_SECRET must be at least 32 characters (openssl rand -base64 32)'),
    SMTP_URL: optional,
    EMAIL_FROM_ADDRESS: optional.pipe(z.email().optional()),
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    /** Sign-in code requests allowed per client IP per minute. */
    AUTH_CODE_REQUESTS_PER_MINUTE: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.coerce.number().int().min(1).max(1000).default(3),
    ),
    /** Sign-in codes sent to one email address per hour, whatever the client IP. */
    AUTH_CODE_REQUESTS_PER_EMAIL_PER_HOUR: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.coerce.number().int().min(1).max(100).default(5),
    ),
    /** Speech-to-text provider (see packages/recognition). Defaults to the labelled mock. */
    SPEECH_PROVIDER: optional,
    SPEECH_API_BASE_URL: optional,
    SPEECH_API_KEY: optional,
    SPEECH_MODEL: optional,
    /** Absolute path for private recordings, or S3-compatible object storage. */
    AUDIO_STORAGE_DIR: optional,
    AUDIO_S3_ENDPOINT: optional,
    AUDIO_S3_BUCKET: optional,
    AUDIO_S3_ACCESS_KEY_ID: optional,
    AUDIO_S3_SECRET_ACCESS_KEY: optional,
    AUDIO_S3_REGION: optional,
    /** Bearer token for POST /api/duels/sweep; the endpoint is off when unset. */
    CRON_SECRET: optional,
    /**
     * Comma-separated sign-in emails of Diwan's founder. Accounts using them receive the
     * reserved «مؤسس ديوان» frame; nobody else can have it.
     */
    FOUNDER_EMAILS: z
      .string()
      .optional()
      .transform((value) =>
        (value ?? '')
          .split(',')
          .map((email) => email.trim().toLowerCase())
          .filter(Boolean),
      ),
    /**
     * Comma-separated sign-in emails of VIP members (premium or distinguished accounts).
     * Accounts using them receive the reserved «عضو VIP» frame.
     */
    VIP_EMAILS: z
      .string()
      .optional()
      .transform((value) =>
        (value ?? '')
          .split(',')
          .map((email) => email.trim().toLowerCase())
          .filter(Boolean),
      ),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && (!env.SMTP_URL || !env.EMAIL_FROM_ADDRESS)) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_URL'],
        message:
          'SMTP_URL and EMAIL_FROM_ADDRESS are required in production (sign-in codes are sent by email)',
      });
    }
    const hasS3 = Boolean(
      env.AUDIO_S3_ENDPOINT &&
      env.AUDIO_S3_BUCKET &&
      env.AUDIO_S3_ACCESS_KEY_ID &&
      env.AUDIO_S3_SECRET_ACCESS_KEY,
    );
    if (env.NODE_ENV === 'production' && !env.AUDIO_STORAGE_DIR && !hasS3) {
      ctx.addIssue({
        code: 'custom',
        path: ['AUDIO_STORAGE_DIR'],
        message:
          'AUDIO_STORAGE_DIR or AUDIO_S3_* is required in production (private storage for recordings)',
      });
    }
    if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) {
      ctx.addIssue({
        code: 'custom',
        path: ['GOOGLE_CLIENT_ID'],
        message: 'Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or neither',
      });
    }
  });

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | undefined;

/**
 * Validated server configuration. Read lazily so that `next build` does not
 * need runtime secrets; the first request fails fast with a clear message
 * when configuration is missing.
 */
export function serverEnv(): ServerEnv {
  if (cached) return cached;
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const problems = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid server configuration (see .env.example):\n${problems}`);
  }
  cached = result.data;
  return cached;
}

export function isGoogleSignInEnabled(): boolean {
  const env = serverEnv();
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}
