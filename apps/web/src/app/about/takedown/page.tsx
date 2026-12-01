import type { Metadata } from 'next';
import Link from 'next/link';
import { TakedownForm } from './takedown-form';

export const metadata: Metadata = {
  title: 'طلب إزالة نص محمي',
  description: 'لأصحاب الحقوق: اطلب إزالة نص محمي نُشر دون إذن.',
};

export default function TakedownPage() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-verse text-3xl font-bold sm:text-4xl">طلب إزالة نص محمي</h1>
      <div className="mt-4 max-w-[62ch] space-y-3 text-ink-soft">
        <p>
          ننشر في المكتبة الشعر الذي صار ملكًا عامًا أو المرخَّص لنا. فإن كان لك حق في نص منشور هنا دون
          إذن، فاملأ الطلب وسنراجعه ونراسلك.
        </p>
        <p>
          لا يلزمك حساب. نستعمل بياناتك لمعالجة الطلب فقط، ولا تظهر لغير المراجعين. ولخطأ في النسبة
          أو اللفظ استعمل «بلّغ عن خطأ» في صفحة البيت. اقرأ أيضًا{' '}
          <Link href="/about/trust" className="text-ink underline underline-offset-4">
            كيف نوثّق الشعر
          </Link>
          .
        </p>
      </div>
      <div className="mt-8">
        <TakedownForm />
      </div>
    </div>
  );
}
