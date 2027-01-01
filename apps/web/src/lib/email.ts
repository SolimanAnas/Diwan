import 'server-only';
import { getBrand } from '@workspace/brand';
import nodemailer, { type Transporter } from 'nodemailer';
import { serverEnv } from './env';
import { smtpOptions } from './smtp-options';

let transporter: Transporter | undefined;

function getTransporter(): Transporter | undefined {
  const { SMTP_URL } = serverEnv();
  if (!SMTP_URL) return undefined;
  transporter ??= nodemailer.createTransport(smtpOptions(SMTP_URL));
  return transporter;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** Build the sign-in code email (plain text and RTL HTML). Exported for tests. */
export function signInCodeEmail(code: string, brandName: string, minutes: number) {
  const subject = `رمز الدخول إلى ${brandName}: ${code}`;
  const text = [
    `رمز الدخول إلى ${brandName}:`,
    '',
    code,
    '',
    `ينتهي الرمز بعد ${minutes} دقائق. إن لم تطلب الدخول فتجاهل هذه الرسالة.`,
  ].join('\n');
  const html = `<!doctype html>
<html lang="ar" dir="rtl">
  <body style="margin:0;padding:24px;background:#F3F4F8;font-family:'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif;color:#17203A;">
    <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border:1px solid #D9DDE7;border-radius:16px;padding:28px;text-align:right;">
      <p style="margin:0 0 16px;font-size:16px;">رمز الدخول إلى ${escapeHtml(brandName)}:</p>
      <p dir="ltr" style="margin:0 0 20px;font-size:34px;letter-spacing:8px;font-weight:700;text-align:center;font-family:ui-monospace,Menlo,Consolas,monospace;">${escapeHtml(code)}</p>
      <p style="margin:0;font-size:14px;color:#565E77;line-height:1.8;">ينتهي الرمز بعد ${minutes} دقائق. إن لم تطلب الدخول فتجاهل هذه الرسالة.</p>
    </div>
  </body>
</html>`;
  return { subject, text, html };
}

export async function sendSignInCode(email: string, code: string, minutes: number): Promise<void> {
  const brand = getBrand();
  const message = signInCodeEmail(code, brand.name, minutes);
  const transport = getTransporter();

  if (!transport) {
    // Development without SMTP: print the code instead of sending it.
    // Production refuses to start without SMTP (see env.ts).
    console.info(`[dev-mail] sign-in code for ${email}: ${code}`);
    return;
  }

  const { EMAIL_FROM_ADDRESS } = serverEnv();
  await transport.sendMail({
    from: { name: brand.nameLatin, address: EMAIL_FROM_ADDRESS ?? 'no-reply@localhost' },
    to: email,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
}
