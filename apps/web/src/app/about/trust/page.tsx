import type { Metadata } from 'next';
import Link from 'next/link';
import { ATTRIBUTION_LABELS, POST_ATTRIBUTION_LABELS } from '@/lib/labels';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({
  path: '/about/trust',
  title: 'كيف نوثّق الشعر',
  description: 'معنى علامات التوثيق والنسبة، ومن أين تأتي النصوص، وكيف تبلّغ عن خطأ.',
});

function Term({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-4 sm:grid-cols-[10rem_1fr] sm:gap-6">
      <dt className="font-verse text-xl font-bold">{term}</dt>
      <dd className="text-ink-soft">{children}</dd>
    </div>
  );
}

export default function TrustPage() {
  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="font-verse text-3xl font-bold sm:text-4xl">كيف نوثّق الشعر</h1>
      <p className="mt-4 max-w-[62ch] text-lg">
        لا ننسب بيتًا إلى شاعر بالظن. كل نص في المكتبة يحمل مرجعه، وحالة حقوقه، ودرجة ثبوت نسبته. وما
        لم نراجعه بعد نقول ذلك.
      </p>

      <h2 className="mt-12 font-verse text-2xl font-bold">علامات الأبيات</h2>
      <dl className="mt-2 divide-y divide-line">
        <Term term={POST_ATTRIBUTION_LABELS.verified}>
          راجعنا لفظ البيت ونسبته على مرجع مذكور، وسجّلنا تاريخ المراجعة. وفي السجال يُوصف البيت بأنه
          موثّق حين يطابق بيتًا موثّقًا في المكتبة مطابقة قوية.
        </Term>
        <Term term={POST_ATTRIBUTION_LABELS.likely}>
          يشبه بيتًا في المكتبة شبهًا قويًا لكنه لا يكفي للجزم، أو أن نسبته في المصادر غير ثابتة.
        </Term>
        <Term term={POST_ATTRIBUTION_LABELS.unverified}>
          لم نطابق البيت مع نصّ في المكتبة أو الأرشيف الكامل.
        </Term>
        <Term term="موثّق في ديوان">
          النص موجود في المكتبة أو الأرشيف الكامل. وقد تختلف المصادر في نسبته إلى شاعر بعينه.
        </Term>
        <Term term={POST_ATTRIBUTION_LABELS.original}>نص كتبه صاحبه ونشره باسمه.</Term>
      </dl>

      <h2 className="mt-12 font-verse text-2xl font-bold">درجات النسبة</h2>
      <dl className="mt-2 divide-y divide-line">
        <Term term={ATTRIBUTION_LABELS.established}>تتفق المصادر على قائله.</Term>
        <Term term={ATTRIBUTION_LABELS.attributed}>يُنسب إلى الشاعر في بعض المصادر دون إجماع.</Term>
        <Term term={ATTRIBUTION_LABELS.disputed}>تختلف المصادر في قائله، ونذكر الأقوال.</Term>
        <Term term={ATTRIBUTION_LABELS.unknown}>لا يُعرف قائله.</Term>
      </dl>

      <h2 className="mt-12 font-verse text-2xl font-bold">من أين تأتي النصوص</h2>
      <div className="mt-4 max-w-[62ch] space-y-4">
        <p>
          نبدأ بمجموعة صغيرة مختارة من الشعر الذي صار ملكًا عامًا. ولا ننقل نصوصًا من مجموعات أو طبعات
          حقوقها غير واضحة أو مقيّدة بالاستعمال غير التجاري.
        </p>
        <p>
          حين نقابل نصًا على مرجع منشور بترخيص يقيّد إعادة الاستعمال، ننسخه بأنفسنا ونذكر المرجع
          للتحقق فقط. والتشكيل في هذه النصوص من عمل محرّرينا.
        </p>
        <p>شعر المعاصرين المحمي بحقوق النشر لا ندخله المكتبة إلا بترخيص من أصحابه.</p>
      </div>

      <h2 className="mt-12 font-verse text-2xl font-bold">التصحيح والإزالة</h2>
      <p className="mt-4 max-w-[62ch]">
        نراجع كل بلاغ عن خطأ في النسبة أو اللفظ أو الحقوق على المرجع الذي استند إليه، ونصحّح السجل
        ونحفظ أثر التصحيح. ونستجيب لطلب صاحب الحق بإزالة أي نص محمي.
      </p>
      <ul className="mt-4 list-inside list-disc space-y-2">
        <li>لخطأ في بيت أو قصيدة: افتح «عن هذا النص ومصدره» في صفحته، واختر «بلّغ عن خطأ».</li>
        <li>
          لصاحب حق في نص منشور هنا:{' '}
          <Link href="/about/takedown" className="underline underline-offset-4">
            طلب إزالة نص محمي
          </Link>
          .
        </li>
      </ul>
    </article>
  );
}
