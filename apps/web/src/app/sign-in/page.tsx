import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SIGN_IN_CODE_LENGTH, SIGN_IN_CODE_MINUTES } from '@/lib/auth';
import { isGoogleSignInEnabled } from '@/lib/env';
import { ButtonLink } from '@/components/ui/button';
import { formatInteger } from '@/lib/format';
import { getViewer, safeNextPath } from '@/lib/viewer';
import { SignInForm } from './sign-in-form';

export const metadata: Metadata = { robots: { index: false }, title: 'الدخول' };

export default async function SignInPage({ searchParams }: PageProps<'/sign-in'>) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const viewer = await getViewer();
  if (viewer) redirect(next ?? '/onboarding');

  // After sign-in, /onboarding sends people with a profile on to `next`.
  const afterSignIn = `/onboarding${next ? `?next=${encodeURIComponent(next)}` : ''}`;

  return (
    <div className="mx-auto w-full max-w-md px-4 py-12 sm:py-20">
      <h1 className="font-verse text-3xl font-bold">الدخول إلى المجلس</h1>
      <p className="mt-3 text-ink-soft">
        نرسل إلى بريدك رمزًا من {formatInteger(SIGN_IN_CODE_LENGTH)} أرقام. لا كلمات مرور. إن لم يكن
        لك حساب أنشأناه لك.
      </p>
      <div className="mt-8">
        <SignInForm
          afterSignIn={afterSignIn}
          googleEnabled={isGoogleSignInEnabled()}
          codeLength={SIGN_IN_CODE_LENGTH}
          codeMinutes={SIGN_IN_CODE_MINUTES}
        />
      </div>
      <div className="mt-8 border-t border-line pt-6" data-testid="guest-entry">
        <ButtonLink href="/" variant="secondary">
          تابِع زائرًا
        </ButtonLink>
        <p className="mt-3 text-sm text-ink-soft">
          تقرأ المكتبة والمجلس، وتحفظ ما يعجبك على هذا الجهاز، وتغيّر المظهر من{' '}
          <Link href="/settings" className="underline underline-offset-4">
            الإعدادات
          </Link>
          . أما النشر والإعجاب والتعليق والسجال مع الآخرين فتحتاج إلى حساب.
        </p>
      </div>
      <p className="mt-6 text-xs text-ink-soft">
        بالمتابعة توافق على{' '}
        <Link href="/terms" className="underline underline-offset-4">
          الشروط
        </Link>{' '}
        و
        <Link href="/privacy" className="underline underline-offset-4">
          سياسة الخصوصية
        </Link>
        .
      </p>
    </div>
  );
}
