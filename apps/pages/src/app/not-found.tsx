import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Button, ButtonLink } from '@/components/button';
import { withBase } from '@/lib/paths';

export const metadata: Metadata = {
  title: 'الصفحة غير موجودة',
  robots: { index: false, follow: true },
};

const QUICK_LINKS = [
  {
    href: '/library/',
    title: 'المكتبة',
    subtitle: 'تصفّح القصائد والشعراء',
  },
  {
    href: '/library/#poets',
    title: 'الشعراء',
    subtitle: 'دليل الشعراء والعصور',
  },
  {
    href: '/about/',
    title: 'عن ديوان',
    subtitle: 'المصادر والتحقّق من الأبيات',
  },
] as const;

export default function NotFound() {
  return (
    <div className="relative isolate mx-auto flex min-h-[calc(100dvh-11rem)] w-full max-w-4xl items-center justify-center overflow-hidden px-4 py-12 sm:px-6 sm:py-16">
      {/* Ambient radial glows aligned with Diwan's gilt & rubric palette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 start-1/2 -z-10 h-72 w-72 -translate-x-1/2 rounded-full bg-gilt/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 end-10 -z-10 h-60 w-60 rounded-full bg-rubric/8 blur-3xl"
      />

      <section
        aria-labelledby="not-found-title"
        className="manuscript-frame relative w-full overflow-hidden p-7 text-center motion-safe:animate-[verse-in_450ms_cubic-bezier(0.22,1,0.36,1)_both] sm:p-12"
      >
        <div className="relative mx-auto max-w-2xl">
          <div className="inline-flex items-center gap-2.5 rounded-full border border-line bg-paper/85 px-4 py-1.5 text-xs font-medium text-ink-soft">
            <Image
              src={withBase('/brand/icon-192.png')}
              alt=""
              width={192}
              height={192}
              className="size-5 rounded-[0.3rem]"
            />
            <span>خطأ ٤٠٤</span>
            <span aria-hidden="true" className="h-1 w-1 rotate-45 bg-rubric" />
            <span>صفحة مفقودة</span>
          </div>

          <p
            aria-hidden="true"
            className="mt-6 font-verse text-5xl font-bold leading-none tracking-tight text-rubric/30 select-none sm:text-6xl"
          >
            ٤٠٤
          </p>

          <h1
            id="not-found-title"
            className="mt-3 font-verse text-3xl font-bold text-ink sm:text-4xl"
          >
            ضاعَ الشطرُ وبقيَ الصدى
          </h1>

          <p className="mx-auto mt-3 max-w-md text-base text-ink-soft">
            لم نجد هذه الصفحة في المكتبة. لعلّ الرابط تغيّر، أو أنّ البيت في موضعٍ آخر.
          </p>

          {/* Verse gutter ornament */}
          <div aria-hidden="true" className="my-7 flex items-center justify-center gap-3">
            <span className="h-px w-16 bg-line" />
            <span className="h-2 w-2 rotate-45 bg-rubric" />
            <span className="h-px w-16 bg-line" />
          </div>

          {/* Direct search recovery */}
          <form
            action={withBase('/library/')}
            method="get"
            role="search"
            className="mx-auto flex max-w-lg flex-col gap-2.5 sm:flex-row"
          >
            <label htmlFor="not-found-search" className="sr-only">
              ابحث في المكتبة عن بيت أو شاعر أو قصيدة
            </label>
            <input
              id="not-found-search"
              name="q"
              type="search"
              placeholder="ابحث عن بيت، أو شاعر، أو قصيدة…"
              enterKeyHint="search"
              autoComplete="off"
              className="min-h-12 min-w-0 flex-1 rounded-(--radius-control) border border-line bg-paper/75 px-4 text-base text-ink placeholder:text-ink-soft/90 transition-colors hover:border-ink-soft"
            />
            <Button type="submit" variant="primary" className="min-h-12 shrink-0 px-6">
              ابحث في المكتبة
            </Button>
          </form>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <ButtonLink href="/" variant="secondary">
              العودة إلى الرئيسية
            </ButtonLink>
            <ButtonLink href="/library/" variant="quiet">
              تصفّح المكتبة ←
            </ButtonLink>
          </div>

          <nav
            aria-label="روابط سريعة"
            className="mt-10 grid grid-cols-1 gap-3 border-t border-line/70 pt-8 text-start sm:grid-cols-3"
          >
            {QUICK_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-(--radius-control) border border-line/80 bg-paper/65 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-rubric/50 hover:bg-surface hover:shadow-sm active:scale-[0.98]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-verse text-lg font-bold text-ink transition-colors group-hover:text-rubric">
                    {item.title}
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rotate-45 bg-line transition-colors group-hover:bg-rubric"
                  />
                </div>
                <p className="mt-1 text-sm text-ink-soft">{item.subtitle}</p>
              </Link>
            ))}
          </nav>
        </div>
      </section>
    </div>
  );
}
