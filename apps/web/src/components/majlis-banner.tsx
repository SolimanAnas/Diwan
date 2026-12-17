import Image from 'next/image';
import Link from 'next/link';

/**
 * The top of the مجلس page: a balcony at sunset behind a navy panel carrying the
 * page title (المجلس, or a section of it). The picture is a dusk scene in both themes,
 * so the panel colours are fixed. The action, when given, lives on the panel.
 */
export function MajlisBanner({
  title = 'المجلس',
  subtitle,
  composeHref,
  composeLabel = 'انشر',
}: {
  title?: string;
  subtitle: string;
  composeHref?: string;
  composeLabel?: string;
}) {
  return (
    <section className="relative isolate overflow-hidden rounded-(--radius-sheet) border border-line/60">
      <Image
        src="/brand/majlis-banner.webp"
        alt=""
        fill
        priority
        sizes="(min-width: 42rem) 42rem, 100vw"
        className="-z-20 object-cover object-left"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10"
        style={{
          background:
            'linear-gradient(to left, rgb(14 19 34 / 0.95) 0%, rgb(14 19 34 / 0.84) 40%, rgb(14 19 34 / 0) 82%)',
        }}
      />
      <div className="flex min-h-28 flex-col justify-center px-5 py-4 sm:min-h-32 sm:px-8">
        <div className="max-w-[62%] sm:max-w-[55%]">
          <h1 className="font-brand text-2xl font-extrabold leading-tight wrap-anywhere text-[#F3EEE0] sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1 text-pretty text-sm leading-6 wrap-anywhere text-[#E4DDCB]">
            {subtitle}
          </p>
          {composeHref ? (
            <Link
              href={composeHref}
              className="mt-3.5 inline-flex min-h-11 items-center rounded-(--radius-control) bg-[#F1DDA6] px-5 text-sm font-semibold text-[#17203A] transition-colors duration-150 hover:bg-[#F7E8BD]"
            >
              {composeLabel}
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
