import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BreadcrumbSeparator } from '@/components/breadcrumb-separator';
import { MatnReader } from '@/components/matn-reader';
import { MATUN, getMatn, type Matn } from '@/content/matun';
import { formatInteger } from '@/lib/format';
import { publicMetadata } from '@/lib/seo';

export function generateStaticParams() {
  return MATUN.map((matn) => ({ slug: matn.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: PageProps<'/matun/[slug]'>): Promise<Metadata> {
  const matn = getMatn((await params).slug);
  if (!matn) return { title: 'المتون العلمية' };
  return publicMetadata({
    path: `/matun/${matn.slug}`,
    title: `${matn.title} — ${matn.author}`,
    description: matn.summary,
    type: 'article',
  });
}

function MatnNeighbourLink({ matn, direction }: { matn: Matn; direction: 'prev' | 'next' }) {
  const prev = direction === 'prev';
  return (
    <Link
      href={`/matun/${matn.slug}`}
      rel={direction}
      className={`flex min-h-16 min-w-0 flex-col justify-center rounded-(--radius-sheet) border border-line bg-surface px-4 py-2.5 transition-colors duration-150 hover:border-ink-soft ${
        prev ? '' : 'text-end'
      }`}
    >
      <span className="text-xs text-ink-soft sm:text-sm">
        {prev ? '→ المتن السابق' : 'المتن التالي ←'}
      </span>
      <span className="line-clamp-1 font-verse text-lg font-bold leading-snug">{matn.title}</span>
      <span className="line-clamp-1 text-xs text-ink-soft">{matn.fieldLabel}</span>
    </Link>
  );
}

export default async function MatnPage({ params }: PageProps<'/matun/[slug]'>) {
  const matn = getMatn((await params).slug);
  if (!matn) notFound();

  const index = MATUN.findIndex((item) => item.slug === matn.slug);
  const previousMatn = index > 0 ? MATUN[index - 1] : null;
  const nextMatn = index >= 0 && index < MATUN.length - 1 ? MATUN[index + 1] : null;
  const chip = 'rounded-full border border-line bg-paper px-2.5 py-0.5 text-ink-soft';

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-4 pb-28 sm:px-6 sm:pt-8">
      <nav aria-label="مسار التصفح" className="text-xs text-ink-soft sm:text-sm">
        <Link href="/library" className="hover:text-ink hover:underline">
          المكتبة
        </Link>
        <BreadcrumbSeparator />
        <Link href="/matun" className="hover:text-ink hover:underline">
          المتون العلمية
        </Link>
        <BreadcrumbSeparator />
        <span>{matn.title}</span>
      </nav>

      <header className="manuscript-frame mt-3 space-y-2.5 p-4 text-center sm:p-7">
        <div aria-hidden="true" className="flex items-center justify-center gap-2.5">
          <span className="h-px flex-1 bg-line/70" />
          <span className="size-1.5 rotate-45 bg-rubric" />
          <span className="h-px flex-1 bg-line/70" />
        </div>
        <h1 className="font-verse text-3xl font-bold leading-tight sm:text-4xl">{matn.title}</h1>
        <p className="text-xs text-ink-soft sm:text-sm">{matn.fullTitle}</p>
        <p className="text-sm font-medium text-rubric sm:text-base">
          {matn.author}
          {matn.authorNote ? (
            <span className="font-normal text-ink-soft"> · {matn.authorNote}</span>
          ) : null}
        </p>
        <ul className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5 text-xs">
          <li className={chip}>{matn.fieldLabel}</li>
          <li className={`${chip} tabular-nums`}>{formatInteger(matn.verseCount)} بيت</li>
          <li className={`${chip} tabular-nums`}>{formatInteger(matn.sections.length)} باب</li>
          <li className={chip}>بحر {matn.meter.replace(/^ال/, '')}</li>
          <li className="rounded-full border border-gilt/40 bg-gilt/10 px-2.5 py-0.5 font-medium text-gilt">
            {matn.level}
          </li>
        </ul>
      </header>

      <details className="group mt-3 rounded-(--radius-sheet) border border-line bg-surface/80 [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-sm font-semibold">
          <span>عن المتن وكيف تدرسه</span>
          <svg
            viewBox="0 0 16 16"
            aria-hidden="true"
            className="size-4 shrink-0 text-ink-soft transition-transform duration-200 group-open:rotate-180"
          >
            <path
              d="M3.5 6l4.5 4.5L12.5 6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </summary>
        <div className="space-y-3 border-t border-line/60 px-4 pt-3 pb-4 text-sm">
          <p className="leading-loose text-ink-soft">{matn.intro}</p>
          <p className="leading-relaxed text-ink-soft">{matn.whyLearn}</p>
          {matn.howToStudy.length > 0 ? (
            <div className="border-t border-line/60 pt-3">
              <h2 className="text-sm font-semibold text-ink">كيف تدرسه؟</h2>
              <ul className="mt-2 space-y-1.5">
                {matn.howToStudy.map((tip) => (
                  <li key={tip} className="flex gap-2">
                    <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rotate-45 bg-gilt" />
                    <span className="leading-relaxed text-ink-soft">{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </details>

      <div className="mt-4">
        <MatnReader matn={matn} />
      </div>

      {previousMatn || nextMatn ? (
        <nav
          aria-label="تنقّل بين المتون"
          className="mt-10 grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3"
        >
          {previousMatn ? <MatnNeighbourLink matn={previousMatn} direction="prev" /> : <span />}
          {nextMatn ? <MatnNeighbourLink matn={nextMatn} direction="next" /> : null}
        </nav>
      ) : null}

      <div className="mt-6 space-y-1 rounded-(--radius-sheet) border border-line/70 bg-surface/60 px-4 py-3 text-xs leading-relaxed text-ink-soft">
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
