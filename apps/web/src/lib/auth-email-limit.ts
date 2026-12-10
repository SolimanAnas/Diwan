/**
 * Sign-in code abuse rules that need no server context, so they can be unit-tested.
 * Used by `auth.ts`.
 */

/** The only email-code endpoints the app calls: send a code, then sign in with it. */
export const USED_EMAIL_OTP_PATHS = ['/email-otp/send-verification-otp', '/sign-in/email-otp'];

/**
 * Email-code endpoints Better Auth also registers that this app never calls. Several of them
 * send the same code email (password reset, email change), so left on they let a caller dodge
 * the per-email hourly limit, which only guards `send-verification-otp`. Diwan has no passwords.
 */
export const UNUSED_EMAIL_OTP_PATHS = [
  '/email-otp/check-verification-otp',
  '/email-otp/verify-email',
  '/email-otp/request-password-reset',
  '/email-otp/reset-password',
  '/forget-password/email-otp',
  '/email-otp/request-email-change',
  '/email-otp/change-email',
];

/**
 * How a mail provider treats the local part (the text before the @). Only providers whose
 * documented behaviour is known are listed: assuming "+tag is ignored" everywhere would be
 * wrong (many hosts treat `a+b` as a different mailbox) and would merge real, distinct people
 * into one counter, locking them out of signing in.
 */
interface Provider {
  /** `a+tag` is delivered to `a`. */
  plusTags: boolean;
  /** Dots in the local part are ignored (`a.b` is `ab`). Gmail only. */
  ignoreDots: boolean;
  /** Domains that deliver to the same mailboxes, mapped to one name. */
  canonicalHost: string;
}

const PROVIDERS: Record<string, Provider> = {
  // Google: plus-tags and dots ignored (support.google.com/mail/answer/7436150).
  'gmail.com': { plusTags: true, ignoreDots: true, canonicalHost: 'gmail.com' },
  'googlemail.com': { plusTags: true, ignoreDots: true, canonicalHost: 'gmail.com' },
  // Microsoft consumer mail: plus addressing supported, dots significant.
  'outlook.com': { plusTags: true, ignoreDots: false, canonicalHost: 'outlook.com' },
  'hotmail.com': { plusTags: true, ignoreDots: false, canonicalHost: 'hotmail.com' },
  'live.com': { plusTags: true, ignoreDots: false, canonicalHost: 'live.com' },
  'msn.com': { plusTags: true, ignoreDots: false, canonicalHost: 'msn.com' },
  // Apple iCloud: plus addressing supported, dots significant.
  'icloud.com': { plusTags: true, ignoreDots: false, canonicalHost: 'icloud.com' },
  'me.com': { plusTags: true, ignoreDots: false, canonicalHost: 'me.com' },
  'mac.com': { plusTags: true, ignoreDots: false, canonicalHost: 'mac.com' },
  // Proton: plus addressing supported; pm.me and proton.me share mailboxes with protonmail.com.
  'proton.me': { plusTags: true, ignoreDots: false, canonicalHost: 'proton.me' },
  'protonmail.com': { plusTags: true, ignoreDots: false, canonicalHost: 'proton.me' },
  'pm.me': { plusTags: true, ignoreDots: false, canonicalHost: 'proton.me' },
  // Fastmail: plus addressing supported.
  'fastmail.com': { plusTags: true, ignoreDots: false, canonicalHost: 'fastmail.com' },
};

/**
 * The mailbox an address delivers to, as far as can be told without asking the mail provider:
 * lower case, and for providers whose behaviour is documented, the `+tag` (and for Gmail the
 * dots) dropped. Any other domain is only lower-cased, because its rules are unknown; the
 * per-IP limit still applies to those.
 *
 * This is only a rate-limit key. It is never used to decide who an account belongs to, so a
 * wrong guess can only make the limit too strict or too loose, never merge two accounts.
 */
export function canonicalMailbox(email: string): string {
  const value = email.trim().toLowerCase();
  const at = value.lastIndexOf('@');
  if (at <= 0) return value;
  const name = value.slice(0, at);
  const host = value.slice(at + 1);
  const provider = PROVIDERS[host];
  // A quoted local part can contain anything; do not interpret it.
  if (!provider || name.startsWith('"')) return value;
  let local = name;
  const plus = local.indexOf('+');
  if (provider.plusTags && plus > 0) local = local.slice(0, plus);
  if (provider.ignoreDots) local = local.replaceAll('.', '');
  return `${local}@${provider.canonicalHost}`;
}
