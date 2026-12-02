import type { Metadata } from 'next';
import { SignInForm } from './sign-in-form';

export const metadata: Metadata = { title: 'الدخول' };

export default function SignInPage() {
  return (
    <div className="mx-auto w-full max-w-md px-4 pb-12 pt-5 sm:py-16">
      <h1 className="font-verse text-3xl font-bold">ادخل المجلس</h1>
      <p className="mt-2 text-ink-soft">
        في هذه النسخة جلستك هي هذا المتصفح: اختر اسمًا ومعرّفًا، فيُحفظ ملفك ومنشوراتك ومكتبتك وسجالاتك
        على جهازك، دون بريد ولا كلمة سر.
      </p>
      <div className="mt-8">
        <SignInForm />
      </div>
    </div>
  );
}
