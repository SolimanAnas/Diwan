import { getBrand } from '@workspace/brand';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ATTRIBUTION_LABELS, VERIFICATION_LABELS } from '@/lib/labels';
import { FULL_APP_URL } from '@/lib/paths';

export const metadata: Metadata = { title: 'عن هذه النسخة' };

export default function AboutPage() {
  const brand = getBrand();
  return (
    <div className="mx-auto w-full max-w-2xl space-y-8 px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-verse text-3xl font-bold sm:text-4xl">عن هذه النسخة</h1>
      <section className="space-y-3">
        <p>
          هذه نسخة المكتبة من {brand.name}: القصائد والشعراء والبحث، صفحات ثابتة تعمل دون خادم. بعد
          أول زيارة تُحفظ المكتبة كلها على جهازك، فتقرؤها وتبحث فيها دون اتصال. ويمكنك تثبيتها على
          الشاشة الرئيسية كتطبيق.
        </p>
        <p className="text-ink-soft">
          المجلس والإلقاء بالصوت والسجال تحتاج إلى حساب وخادم، فهي في التطبيق الكامل وحده
          {FULL_APP_URL ? (
            <>
              {' '}
              (
              <a href={FULL_APP_URL} className="underline underline-offset-4">
                افتحه
              </a>
              )
            </>
          ) : null}
          .
        </p>
      </section>
      <section className="space-y-3">
        <h2 className="font-verse text-2xl font-bold">كيف نوثّق الشعر</h2>
        <p>
          لا ننسب بيتًا إلى شاعر بالظن. كل قصيدة هنا تحمل مرجعها، وحالة حقوقها، ودرجة ثبوت نسبتها (
          {Object.values(ATTRIBUTION_LABELS).join('، ')}). ولا ننشر إلا ما صار ملكًا عامًا أو رُخّص لنا.
        </p>
        <p>
          «{VERIFICATION_LABELS.verified}» يعني أن محرّرينا قابلوا النص على مرجعه. تجد التفاصيل تحت
          كل قصيدة في «عن هذه القصيدة ومصدرها».
        </p>
      </section>
      <p>
        <Link href="/library/" className="underline underline-offset-4">
          إلى المكتبة
        </Link>
      </p>
    </div>
  );
}
