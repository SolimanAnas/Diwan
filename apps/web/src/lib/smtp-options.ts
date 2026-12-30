/** Mail servers on this machine (Mailpit in development and CI) need no encryption. */
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Nodemailer options for `SMTP_URL`. Only SMTP is accepted (a connection URL can otherwise pick
 * another transport). Sign-in codes must not cross the network in the clear, so a plain `smtp://`
 * server has to offer STARTTLS, unless it runs on this machine or the URL says
 * `?requireTLS=false`. Messages never read files or fetch URLs.
 */
export function smtpOptions(smtpUrl: string) {
  // The URL holds the password, so it never goes into an error message.
  if (!URL.canParse(smtpUrl)) throw new Error('SMTP_URL is not a valid URL');
  const url = new URL(smtpUrl);
  if (url.protocol !== 'smtp:' && url.protocol !== 'smtps:') {
    throw new Error('SMTP_URL must start with smtp:// or smtps://');
  }
  const mustEncrypt =
    url.protocol === 'smtp:' && !LOOPBACK.has(url.hostname) && !url.searchParams.has('requireTLS');
  return {
    url: smtpUrl,
    disableFileAccess: true,
    disableUrlAccess: true,
    ...(mustEncrypt ? { requireTLS: true } : {}),
  };
}
