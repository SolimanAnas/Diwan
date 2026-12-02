import { getBrand } from '@workspace/brand';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ATTRIBUTION_LABELS, VERIFICATION_LABELS } from '@/lib/labels';
import { FULL_APP_URL } from '@/lib/paths';

export const metadata: Metadata = { title: 'عن هذه النسخة' };

export default function AboutPage() {
  const brand = getBrand();
  return (
    <div className="mx-auto w-full max-w-2xl space-y-8 px-4 pb-10 pt-4 sm:px-6 sm:pb-14 sm:pt-14">
      <h1 className="font-verse text-3xl font-bold sm:text-4xl">عن هذه النسخة</h1>
      <section className="space-y-3">
        <p>
          هذه النسخة المحلية من {brand.name}: المكتبة والمجلس والسجال والورد اليومي، تعمل كلها في
          متصفحك دون خادم. بعد أول زيارة تُحفظ على جهازك فتعمل دون اتصال، ويمكنك تثبيتها على الشاشة
          الرئيسية كتطبيق.
        </p>
        <ul className="list-disc space-y-2 ps-6">
          <li>الدخول: جلستك هي هذا المتصفح. تختار اسمًا ومعرّفًا، ويُحفظان على جهازك وحده.</li>
          <li>المجلس: منشورات تجريبية للقراءة، ومنشوراتك وردودك تُحفظ هنا ولا يراها غيرك.</li>
          <li>السجال: مع خصم افتراضي يجيب من أبيات المكتبة الموثّقة، وتكتب أبياتك بيدك.</li>
          <li>مكتبتي: ما حفظته من أبيات وقصائد وشعراء ومنشورات.</li>
        </ul>
        <p className="text-ink-soft">
          المنشورات الحقيقية، والسجال مع الناس، والإلقاء بالصوت، والتصنيف، تحتاج إلى حساب وخادم، فهي
          في التطبيق الكامل وحده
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
