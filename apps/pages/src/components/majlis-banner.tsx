import Image from 'next/image';
import Link from 'next/link';
import { withBase } from '@/lib/paths';

/**
 * The top of the مجلس page: a balcony at sunset behind a navy panel carrying the
 * page title. The picture is a dusk scene in both themes, so the panel colours
 * are fixed. The «انشر» action, when given, lives on the panel.
 */
export function MajlisBanner({
  subtitle,
  composeHref,
}: {
  subtitle: string;
  composeHref?: string;
}) {
  return (
    <section className="relative isolate overflow-hidden rounded-(--radius-sheet) border border-line/60">
      <Image
        src={withBase('/brand/majlis-banner.webp')}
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
      <div className="flex min-h-44 flex-col justify-center px-6 py-6 sm:min-h-52 sm:px-9">
        <div className="max-w-[62%] sm:max-w-[55%]">
          <h1 className="font-brand text-3xl font-extrabold leading-tight text-[#F3EEE0] sm:text-4xl">
            المجلس
          </h1>
          <p className="mt-1.5 text-pretty text-sm leading-6 text-[#E4DDCB] sm:text-base">
            {subtitle}
          </p>
          <Image
            src={withBase('/brand/separator.webp')}
            alt=""
            width={640}
            height={48}
            className="mt-3 h-auto w-32 brightness-150 sm:w-40"
          />
          {composeHref ? (
            <Link
              href={composeHref}
              className="max-sm:hidden mt-3.5 inline-flex min-h-11 items-center rounded-(--radius-control) bg-[#F1DDA6] px-5 text-sm font-semibold text-[#17203A] transition-colors duration-150 hover:bg-[#F7E8BD]"
            >
              انشر
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
