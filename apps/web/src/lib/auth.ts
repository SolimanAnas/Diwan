import 'server-only';
import { randomUUID } from 'node:crypto';
import { getBrand } from '@workspace/brand';
import { schema } from '@workspace/db';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { emailOTP } from 'better-auth/plugins';
import { sql } from 'drizzle-orm';
import { canonicalMailbox, UNUSED_EMAIL_OTP_PATHS } from './auth-email-limit';
import { getDb } from './db';
import { sendSignInCode } from './email';
import { serverEnv } from './env';

export const SIGN_IN_CODE_LENGTH = 6;
export const SIGN_IN_CODE_MINUTES = 10;

/**
 * Origins allowed to call /api/auth. APP_URL is always trusted. In development
 * the app is often opened via localhost while APP_URL is a LAN address (or the
 * reverse), so the loopback aliases on the same port are trusted too.
 */
function trustedOrigins(appUrl: string, nodeEnv: string): string[] {
  const origin = new URL(appUrl);
  const origins = new Set([origin.origin]);
  if (nodeEnv !== 'production') {
    const port = origin.port ? `:${origin.port}` : '';
    for (const host of ['localhost', '127.0.0.1', '[::1]']) {
      origins.add(`${origin.protocol}//${host}${port}`);
    }
  }
  return [...origins];
}

const SEND_CODE_PATH = '/email-otp/send-verification-otp';
const EMAIL_CODE_WINDOW_MS = 60 * 60 * 1000;

/**
 * Count a sign-in code request for one email address (fixed one-hour window,
 * kept in Better Auth's rate_limits table) and say whether it is allowed. The
 * per-IP limit alone lets many addresses flood one inbox.
 */
async function emailCodeAllowed(email: string, max: number): Promise<boolean> {
  const { rateLimits } = schema;
  const now = Date.now();
  const windowStart = now - EMAIL_CODE_WINDOW_MS;
  const expired = sql`${rateLimits.lastRequest} < ${windowStart}::bigint`;
  const [row] = await getDb()
    .insert(rateLimits)
    .values({ id: randomUUID(), key: `email-otp:${email}`, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${expired} THEN 1 ELSE ${rateLimits.count} + 1 END`,
        lastRequest: sql`CASE WHEN ${expired} THEN ${now}::bigint ELSE ${rateLimits.lastRequest} END`,
      },
    })
    .returning({ count: rateLimits.count });
  return (row?.count ?? 0) <= max;
}

function createAuth() {
  const env = serverEnv();
  const brand = getBrand();
  const google =
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
      : undefined;

  return betterAuth({
    appName: brand.nameLatin,
    baseURL: env.APP_URL,
    trustedOrigins: trustedOrigins(env.APP_URL, env.NODE_ENV),
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(getDb(), { provider: 'pg', schema, usePlural: true }),
    user: {
      additionalFields: {
        // Server-controlled: never accepted from client input.
        role: { type: 'string', required: false, defaultValue: 'user', input: false },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    account: {
      // Google verifies email ownership, so a Google sign-in may join an
      // existing account with the same email (created by email code).
      accountLinking: { enabled: true, trustedProviders: ['google'] },
    },
    socialProviders: google ? { google } : {},
    // Endpoints the app never calls but that send the same code email (password reset, email
    // change) would sidestep the per-email limit below. Off: Diwan has no passwords.
    disabledPaths: UNUSED_EMAIL_OTP_PATHS,
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== SEND_CODE_PATH) return;
        const email = (ctx.body as { email?: unknown } | undefined)?.email;
        if (typeof email !== 'string' || email.trim() === '') return;
        const allowed = await emailCodeAllowed(
          canonicalMailbox(email),
          env.AUTH_CODE_REQUESTS_PER_EMAIL_PER_HOUR,
        );
        if (!allowed) {
          throw new APIError('TOO_MANY_REQUESTS', {
            code: 'EMAIL_RATE_LIMITED',
            message: 'Too many sign-in codes for this email address. Try again later.',
          });
        }
      }),
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 100,
      customRules: {
        // The header reads the session on every page; that read is cheap and not a guessing
        // surface, and counting it makes busy visitors (or one shared address) lose their sign-in.
        '/get-session': false,
        '/email-otp/send-verification-otp': { window: 60, max: env.AUTH_CODE_REQUESTS_PER_MINUTE },
        // Verifying is cheaper to allow than sending (each code also caps its own attempts).
        '/sign-in/email-otp': {
          window: 60,
          max: Math.max(10, env.AUTH_CODE_REQUESTS_PER_MINUTE * 3),
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: SIGN_IN_CODE_LENGTH,
        expiresIn: SIGN_IN_CODE_MINUTES * 60,
        allowedAttempts: 5,
        storeOTP: 'hashed',
        rateLimit: { window: 60, max: env.AUTH_CODE_REQUESTS_PER_MINUTE },
        async sendVerificationOTP({ email, otp }) {
          await sendSignInCode(email, otp, SIGN_IN_CODE_MINUTES);
        },
      }),
      // Must be last: lets server actions set auth cookies.
      nextCookies(),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;

const globalForAuth = globalThis as unknown as { __auth?: Auth };

/** The Better Auth instance, created on first use (not at build time). */
export function getAuth(): Auth {
  globalForAuth.__auth ??= createAuth();
  return globalForAuth.__auth;
}
