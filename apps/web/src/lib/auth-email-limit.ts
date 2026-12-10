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

const GOOGLE_HOSTS = new Set(['gmail.com', 'googlemail.com']);

/**
 * The mailbox an address delivers to, as far as can be told without asking the mail provider:
 * lower case, the `+tag` dropped, and for Gmail the dots in the name dropped. Without this,
 * `victim+1@gmail.com`, `victim+2@gmail.com` and `v.ictim@gmail.com` each get their own
 * counter while all filling one inbox.
 */
export function canonicalMailbox(email: string): string {
  const value = email.trim().toLowerCase();
  const at = value.lastIndexOf('@');
  if (at <= 0) return value;
  let name = value.slice(0, at);
  let host = value.slice(at + 1);
  const plus = name.indexOf('+');
  if (plus > 0) name = name.slice(0, plus);
  if (GOOGLE_HOSTS.has(host)) {
    name = name.replaceAll('.', '');
    host = 'gmail.com';
  }
  return `${name}@${host}`;
}
