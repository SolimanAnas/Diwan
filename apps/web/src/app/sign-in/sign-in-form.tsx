'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { FormMessage, TextField } from '@/components/ui/field';
import { authClient } from '@/lib/auth-client';
import { formatInteger } from '@/lib/format';
import { useHydrated } from '@/lib/use-hydrated';

const RESEND_SECONDS = 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

interface SignInFormProps {
  afterSignIn: string;
  googleEnabled: boolean;
  codeLength: number;
  codeMinutes: number;
}

type AuthError = { status?: number; code?: string; message?: string } | null | undefined;

/** Map auth errors to plain, actionable Arabic. */
function describeError(error: AuthError): string {
  if (!error) return 'حدث خطأ غير متوقع. حاول مرة أخرى.';
  if (error.code === 'EMAIL_RATE_LIMITED') {
    return 'أرسلنا رموزًا كثيرة إلى هذا البريد. انتظر ساعة ثم حاول مرة أخرى، أو استخدم آخر رمز وصلك.';
  }
  if (error.status === 429) return 'محاولات كثيرة في وقت قصير. انتظر دقيقة ثم حاول مرة أخرى.';
  switch (error.code) {
    case 'INVALID_OTP':
      return 'الرمز غير صحيح. تحقّق منه وأعد كتابته.';
    case 'OTP_EXPIRED':
      return 'انتهت صلاحية الرمز. اطلب رمزًا جديدًا.';
    case 'TOO_MANY_ATTEMPTS':
      return 'تجاوزت عدد المحاولات لهذا الرمز. اطلب رمزًا جديدًا.';
    case 'INVALID_EMAIL':
      return 'عنوان البريد غير صالح.';
    default:
      return 'تعذّر إكمال الطلب. تحقّق من الاتصال ثم حاول مرة أخرى.';
  }
}

export function SignInForm({
  afterSignIn,
  googleEnabled,
  codeLength,
  codeMinutes,
}: SignInFormProps) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const codeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  useEffect(() => {
    if (step === 'code') codeInput.current?.focus();
  }, [step]);

  async function sendCode(address: string): Promise<boolean> {
    setPending(true);
    setError(null);
    setNotice(null);
    const { error: sendError } = await authClient.emailOtp.sendVerificationOtp({
      email: address,
      type: 'sign-in',
    });
    setPending(false);
    if (sendError) {
      setError(describeError(sendError));
      return false;
    }
    setResendIn(RESEND_SECONDS);
    return true;
  }

  async function onSubmitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Read the field directly: it may have been filled before hydration.
    const address = String(new FormData(event.currentTarget).get('email') ?? '').trim();
    if (!EMAIL_RE.test(address)) {
      setError('اكتب عنوان بريد صحيحًا، مثل name@example.com');
      return;
    }
    setEmail(address);
    if (await sendCode(address)) {
      setCode('');
      setStep('code');
    }
  }

  async function onSubmitCode(event: FormEvent) {
    event.preventDefault();
    if (code.length !== codeLength) {
      setError(`اكتب الرمز كاملًا: ${formatInteger(codeLength)} أرقام.`);
      return;
    }
    setPending(true);
    setError(null);
    const { error: verifyError } = await authClient.signIn.emailOtp({
      email,
      otp: code,
    });
    if (verifyError) {
      setPending(false);
      setError(describeError(verifyError));
      return;
    }
    router.replace(afterSignIn);
    router.refresh();
  }

  async function onResend() {
    if (await sendCode(email)) setNotice('أرسلنا رمزًا جديدًا.');
  }

  async function onGoogle() {
    setPending(true);
    setError(null);
    const { error: googleError } = await authClient.signIn.social({
      provider: 'google',
      callbackURL: afterSignIn,
    });
    if (googleError) {
      setPending(false);
      setError(describeError(googleError));
    }
  }

  if (step === 'code') {
    return (
      <form onSubmit={onSubmitCode} className="space-y-5" noValidate>
        <p className="text-ink">
          أرسلنا الرمز إلى{' '}
          <bdi dir="ltr" className="font-medium">
            {email}
          </bdi>
          . ينتهي بعد {formatInteger(codeMinutes)} دقائق.
        </p>
        <TextField
          ref={codeInput}
          label="رمز الدخول"
          name="code"
          dir="ltr"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern={`[0-9]{${codeLength}}`}
          maxLength={codeLength}
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/gu, '').slice(0, codeLength))}
          className="text-center text-2xl tracking-[0.5em]"
          required
        />
        {error ? <FormMessage tone="error">{error}</FormMessage> : null}
        {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'جارٍ التحقق…' : 'ادخل'}
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <button
            type="button"
            onClick={onResend}
            disabled={pending || resendIn > 0}
            className="min-h-11 rounded-md text-ink underline-offset-4 hover:underline disabled:text-ink-soft disabled:no-underline"
          >
            {resendIn > 0 ? `إعادة الإرسال بعد ${formatInteger(resendIn)} ث` : 'أرسل رمزًا جديدًا'}
          </button>
          <button
            type="button"
            onClick={() => {
              setStep('email');
              setError(null);
              setNotice(null);
            }}
            className="min-h-11 rounded-md text-ink underline-offset-4 hover:underline"
          >
            غيّر البريد
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmitEmail} className="space-y-5" noValidate>
        <TextField
          label="البريد الإلكتروني"
          name="email"
          type="email"
          dir="ltr"
          autoComplete="email"
          inputMode="email"
          placeholder="name@example.com"
          defaultValue={email}
          className="text-start"
          required
        />
        {error ? <FormMessage tone="error">{error}</FormMessage> : null}
        <Button type="submit" className="w-full" disabled={!hydrated || pending}>
          {pending ? 'جارٍ الإرسال…' : 'أرسل رمز الدخول'}
        </Button>
      </form>

      {googleEnabled ? (
        <>
          <div className="flex items-center gap-3 text-sm text-ink-soft" aria-hidden="true">
            <span className="h-px flex-1 bg-line" />
            أو
            <span className="h-px flex-1 bg-line" />
          </div>
          <Button
            variant="secondary"
            className="w-full"
            onClick={onGoogle}
            disabled={!hydrated || pending}
          >
            <svg viewBox="0 0 18 18" aria-hidden="true" className="size-[18px]">
              <path
                fill="#4285F4"
                d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"
              />
              <path
                fill="#34A853"
                d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.7H.96v2.33A9 9 0 0 0 9 18z"
              />
              <path
                fill="#FBBC05"
                d="M3.96 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.28-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3-2.33z"
              />
              <path
                fill="#EA4335"
                d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3 2.33C4.67 5.16 6.66 3.58 9 3.58z"
              />
            </svg>
            المتابعة بحساب Google
          </Button>
        </>
      ) : null}
    </div>
  );
}
