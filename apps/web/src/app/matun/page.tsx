import type { Metadata } from 'next';
import Link from 'next/link';
import { BreadcrumbSeparator } from '@/components/breadcrumb-separator';
import { MatunCatalog, type MatnCardItem } from '@/components/matun-catalog';
import { MATN_FIELDS, MATUN } from '@/content/matun';
import { formatInteger } from '@/lib/format';

export const metadata: Metadata = {
  title: 'المتون العلمية',
  description:
    'موسوعة المتون العلمية المنظومة: تحفة الأطفال والجزرية والبيقونية ونظم الآجرومية وألفية ابن مالك والسلّم المنورق والشاطبية، بنصّ المتن وشرحه.',
};

export default function MatunPage() {
  const totalVerses = MATUN.reduce((sum, matn) => sum + matn.verseCount, 0);
  const activeFields = MATN_FIELDS.filter((field) => MATUN.some((matn) => matn.field === field.id));
  const catalogItems: MatnCardItem[] = MATUN.map((matn) => ({
    slug: matn.slug,
    title: matn.title,
    fullTitle: matn.fullTitle,
    author: matn.author,
    field: matn.field,
    fieldLabel: matn.fieldLabel,
    meter: matn.meter,
    level: matn.level,
    summary: matn.summary,
    verseCount: matn.verseCount,
    sectionCount: matn.sections.length,
    hasAudio: Boolean(matn.audio && matn.audio.reciters.length > 0),
    timedAudio: Boolean(matn.audio?.timed),
  }));

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-4 pb-24 sm:px-6 sm:pt-8">
      <nav aria-label="مسار التصفح" className="text-xs text-ink-soft sm:text-sm">
        <Link href="/library" className="hover:text-ink hover:underline">
          المكتبة
        </Link>
        <BreadcrumbSeparator />
        <span>المتون العلمية</span>
      </nav>

      <header className="manuscript-frame mt-3 p-5 text-center sm:p-7">
        <div aria-hidden="true" className="flex items-center justify-center gap-2.5">
          <span className="h-px flex-1 bg-line/70" />
          <span className="size-1.5 rotate-45 bg-rubric" />
          <span className="h-px flex-1 bg-line/70" />
        </div>
        <h1 className="mt-3 font-verse text-3xl font-bold leading-tight sm:text-5xl">
          المتون العلمية
        </h1>
        <p className="mx-auto mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft sm:text-base">
          المنظومات التي حفظ بها العلماء علومهم: التجويد والقراءات والحديث والنحو والمنطق — بنصّها
          المضبوط وأبوابها، وشرحٍ موجز وتلاوةٍ صوتية مع تتبّع الحفظ.
        </p>

        <dl className="mx-auto mt-4 grid max-w-md grid-cols-3 divide-x divide-x-reverse divide-line/70 border-t border-line/70 pt-3 text-center">
          <div className="px-2">
            <dt className="text-[11px] text-ink-soft sm:text-xs">المتون</dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums sm:text-base">
              {formatInteger(MATUN.length)}
            </dd>
          </div>
          <div className="px-2">
            <dt className="text-[11px] text-ink-soft sm:text-xs">الأبيات</dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums sm:text-base">
              {formatInteger(totalVerses)}
            </dd>
          </div>
          <div className="px-2">
            <dt className="text-[11px] text-ink-soft sm:text-xs">العلوم</dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums sm:text-base">
              {formatInteger(activeFields.length)}
            </dd>
          </div>
        </dl>
      </header>

      <MatunCatalog items={catalogItems} fields={MATN_FIELDS} />

      <p className="mt-10 rounded-(--radius-sheet) border border-line/70 bg-surface/60 px-4 py-3 text-xs leading-relaxed text-ink-soft">
        نصوص المتون مأخوذة من «ويكي مصدر» وهي من التراث العام؛ والشرح الموجود هنا تأليف ديوان، وهو
        للتقريب لا يغني عن الشروح المطوّلة ولا عن القراءة على شيخ.
      </p>
    </div>
  );
}
