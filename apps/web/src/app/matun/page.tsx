import type { Metadata } from 'next';
import Link from 'next/link';
import { BreadcrumbSeparator } from '@/components/breadcrumb-separator';
import { MatunCatalog, type MatnCardItem } from '@/components/matun-catalog';
import { MATN_FIELDS, MATUN } from '@/content/matun';
import { formatInteger } from '@/lib/format';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({
  path: '/matun',
  title: 'المتون العلمية',
  description:
    'موسوعة المتون العلمية المنظومة: تحفة الأطفال والجزرية والبيقونية ونظم الآجرومية وألفية ابن مالك والسلّم المنورق والشاطبية، بنصّ المتن وشرحه.',
});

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

      <header className="matun-hero mt-2 sm:mt-3">
        <div className="matun-hero-body">
          <h1 className="matun-hero-title">المتون العلمية</h1>
          <p className="matun-hero-sub">أمهات المنظومات العلمية، مضبوطةً ومشروحةً ومسموعة</p>
          <dl className="matun-hero-stats">
            <div className="matun-hero-stat">
              <dd className="tabular-nums">{formatInteger(MATUN.length)}</dd>
              <dt>متون</dt>
            </div>
            <span aria-hidden="true" className="matun-hero-dot" />
            <div className="matun-hero-stat">
              <dd className="tabular-nums">{formatInteger(totalVerses)}</dd>
              <dt>بيتًا</dt>
            </div>
            <span aria-hidden="true" className="matun-hero-dot" />
            <div className="matun-hero-stat">
              <dd className="tabular-nums">{formatInteger(activeFields.length)}</dd>
              <dt>علوم</dt>
            </div>
          </dl>
        </div>
      </header>

      <MatunCatalog items={catalogItems} fields={MATN_FIELDS} />

      <p className="mt-10 rounded-(--radius-sheet) border border-line/70 bg-surface/60 px-4 py-3 text-xs leading-relaxed text-ink-soft">
        نصوص المتون مأخوذة من «ويكي مصدر» وهي من التراث العام؛ والشرح الموجود هنا تأليف ديوان، وهو
        للتقريب لا يغني عن الشروح المطوّلة ولا عن القراءة على شيخ.
      </p>
    </div>
  );
}
