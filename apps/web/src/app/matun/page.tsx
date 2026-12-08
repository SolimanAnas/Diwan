import type { Metadata } from 'next';
import Link from 'next/link';
import { MATN_FIELDS, MATUN } from '@/content/matun';
import { formatInteger } from '@/lib/format';

export const metadata: Metadata = {
  title: 'المتون العلمية',
  description:
    'موسوعة المتون العلمية المنظومة: تحفة الأطفال والجزرية والبيقونية ونظم الآجرومية والسلّم المنورق، بنصّ المتن وشرحه.',
};

export default function MatunPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-3 pb-24 pt-4 sm:px-6 sm:pt-8">
      <header className="space-y-1 px-1">
        <h1 className="font-verse text-3xl font-bold leading-tight sm:text-5xl">المتون العلمية</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-ink-soft sm:text-base">
          المنظومات التي حفظ بها العلماء علومهم: التجويد والحديث والنحو والمنطق. لكل متن نصّه مقسّمًا
          إلى أبواب، وشرحٌ موجز للباب ولأبيات منه، وفهرس وبحث داخل المتن.
        </p>
      </header>

      {MATN_FIELDS.map((field) => {
        const items = MATUN.filter((matn) => matn.field === field.id);
        if (items.length === 0) return null;
        return (
          <section key={field.id} aria-labelledby={`field-${field.id}`} className="mt-8">
            <h2
              id={`field-${field.id}`}
              className="flex items-center gap-2 font-verse text-xl font-bold sm:text-2xl"
            >
              <span aria-hidden="true" className="size-2 rotate-45 bg-rubric" />
              {field.label}
            </h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {items.map((matn) => (
                <li key={matn.slug}>
                  <Link
                    href={`/matun/${matn.slug}`}
                    className="manuscript-frame group flex h-full flex-col gap-2 p-4 transition-shadow hover:shadow-md sm:p-5"
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="font-verse text-2xl font-bold leading-tight">
                        {matn.title}
                      </span>
                      <span className="shrink-0 rounded-full border border-gilt/40 bg-gilt/10 px-2.5 py-0.5 text-xs font-medium text-gilt">
                        {matn.level}
                      </span>
                    </span>
                    <span className="text-sm text-ink-soft">{matn.author}</span>
                    <span className="text-sm leading-relaxed">{matn.summary}</span>
                    <span className="mt-auto flex items-center justify-between pt-2 text-xs text-ink-soft">
                      <span>
                        {formatInteger(matn.verseCount)} بيت · {formatInteger(matn.sections.length)}{' '}
                        باب · بحر {matn.meter.replace(/^ال/, '')}
                      </span>
                      <span className="font-medium text-rubric group-hover:underline">
                        ابدأ القراءة ←
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <p className="mt-10 px-1 text-xs leading-relaxed text-ink-soft">
        نصوص المتون مأخوذة من «ويكي مصدر» وهي من التراث العام؛ والشرح الموجود هنا تأليف ديوان، وهو
        للتقريب لا يغني عن الشروح المطوّلة ولا عن القراءة على شيخ.
      </p>
    </div>
  );
}
