import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BreadcrumbSeparator } from '@/components/breadcrumb-separator';
import { MatnReader } from '@/components/matn-reader';
import { MATUN, getMatn } from '@/content/matun';
import { formatInteger } from '@/lib/format';

export function generateStaticParams() {
  return MATUN.map((matn) => ({ slug: matn.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: PageProps<'/matun/[slug]'>): Promise<Metadata> {
  const matn = getMatn((await params).slug);
  if (!matn) return { title: 'المتون العلمية' };
  return { title: `${matn.title} — ${matn.author}`, description: matn.summary };
}

export default async function MatnPage({ params }: PageProps<'/matun/[slug]'>) {
  const matn = getMatn((await params).slug);
  if (!matn) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-28 pt-3 sm:px-6 sm:pt-6">
      <nav aria-label="مسار التصفح" className="px-1 text-xs text-ink-soft">
        <Link href="/matun" className="hover:text-ink hover:underline">
          المتون العلمية
        </Link>
        <BreadcrumbSeparator />
        <span>{matn.title}</span>
      </nav>

      <header className="mt-3 space-y-2 px-1">
        <h1 className="font-verse text-3xl font-bold leading-tight sm:text-5xl">{matn.title}</h1>
        <p className="text-sm text-ink-soft">{matn.fullTitle}</p>
        <ul className="flex flex-wrap gap-1.5 pt-1 text-xs">
          {[
            matn.fieldLabel,
            `${formatInteger(matn.verseCount)} بيت`,
            `${formatInteger(matn.sections.length)} باب`,
            `بحر ${matn.meter.replace(/^ال/, '')}`,
            matn.level,
          ].map((tag) => (
            <li
              key={tag}
              className="rounded-full border border-line bg-paper/70 px-2.5 py-0.5 leading-5 text-ink-soft"
            >
              {tag}
            </li>
          ))}
        </ul>
      </header>

      <section
        aria-labelledby="matn-about"
        className="mt-5 space-y-3 rounded-(--radius-sheet) border border-line bg-surface/70 p-4"
      >
        <h2 id="matn-about" className="text-sm font-semibold">
          عن المتن
        </h2>
        <p className="text-sm text-ink-soft">
          <span className="font-semibold text-ink">الناظم:</span> {matn.author} — {matn.authorNote}.
        </p>
        <p className="leading-loose text-ink-soft">{matn.intro}</p>
        <p className="text-sm text-ink-soft">{matn.whyLearn}</p>
        {matn.howToStudy.length > 0 ? (
          <div className="border-t border-line/60 pt-3">
            <h3 className="text-sm font-semibold">كيف تدرسه؟</h3>
            <ul className="mt-1.5 space-y-1.5 text-sm">
              {matn.howToStudy.map((tip) => (
                <li key={tip} className="flex gap-2">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rotate-45 bg-gilt" />
                  <span className="leading-relaxed text-ink-soft">{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <div className="mt-6">
        <MatnReader matn={matn} />
      </div>

      <div className="mt-10 space-y-1 px-1 text-xs leading-relaxed text-ink-soft">
        <p>{matn.source}</p>
        {matn.audio ? (
          <p>
            {matn.audio.source}
            {matn.audio.note ? ` ${matn.audio.note}` : ''}
          </p>
        ) : null}
      </div>
    </div>
  );
}
