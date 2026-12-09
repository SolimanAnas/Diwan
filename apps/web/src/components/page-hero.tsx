import Image from 'next/image';
import type { ReactNode } from 'react';

/**
 * A full-width scenic banner under the header: the whole picture is shown (never
 * cropped), its lower edge fades into the page, and the title sits on the empty side.
 */
export function PageHero({
  src,
  width,
  height,
  title,
  tagline,
  quality,
  centered,
  titleClassName = 'font-verse',
}: {
  src: string;
  width: number;
  height: number;
  title: string;
  tagline?: ReactNode;
  /** Must be listed in next.config images.qualities. */
  quality?: number;
  /** Centre the text in the picture's empty middle band (art on the left, ornament on the right). */
  centered?: boolean;
  /** Font utility for the title. */
  titleClassName?: string;
}) {
  return (
    <section className="page-hero relative mx-auto w-full max-w-[1400px]">
      <Image
        src={src}
        alt=""
        width={width}
        height={height}
        priority
        quality={quality}
        sizes="(min-width: 1400px) 1400px, 100vw"
        className="page-hero-art block h-auto w-full"
      />
      <div
        className={
          centered
            ? 'absolute inset-y-0 left-[50%] flex w-[36%] flex-col items-center justify-center pb-1 text-center'
            : 'absolute inset-y-0 start-0 flex w-[52%] flex-col justify-center pb-1 pe-3 ps-6 sm:pe-10'
        }
      >
        <h1
          className={`${titleClassName} text-2xl font-bold leading-tight text-[#202B3D] sm:text-5xl`}
        >
          {title}
        </h1>
        {tagline ? (
          <>
            <span aria-hidden="true" className="my-0.5 flex w-full items-center gap-1.5 sm:my-2">
              <span className="h-px flex-1 bg-[#A7803F]/70" />
              <span className="size-1.5 rotate-45 bg-[#A7803F]" />
              <span className="h-px flex-1 bg-[#A7803F]/70" />
            </span>
            <p className="text-[0.75rem] leading-snug text-[#202B3D]/90 sm:text-lg">{tagline}</p>
          </>
        ) : null}
      </div>
    </section>
  );
}
