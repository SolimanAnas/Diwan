import Image from 'next/image';
import type { ReactNode } from 'react';

/**
 * The banner picture; with `darkSrc` a second picture is shown in the dark theme instead
 * (the other one is hidden with CSS, and the dark one only loads once it is shown).
 */
export function BannerArt({
  src,
  darkSrc,
  width,
  height,
  quality,
  className,
}: {
  src: string;
  darkSrc?: string;
  width: number;
  height: number;
  quality?: number;
  className: string;
}) {
  return (
    <>
      <Image
        src={src}
        alt=""
        width={width}
        height={height}
        priority
        quality={quality}
        sizes="(min-width: 1400px) 1400px, 100vw"
        className={`${className} ${darkSrc ? 'banner-art-light' : ''} block h-auto w-full`}
      />
      {darkSrc ? (
        <Image
          src={darkSrc}
          alt=""
          width={2400}
          height={595}
          loading="lazy"
          quality={92}
          sizes="(min-width: 1400px) 1400px, 100vw"
          className={`${className} banner-art-dark h-auto w-full`}
        />
      ) : null}
    </>
  );
}

/**
 * A full-width scenic banner under the header: the whole picture is shown (never
 * cropped), its lower edge fades into the page, and the title sits on the empty side.
 */
export function PageHero({
  src,
  darkSrc,
  width,
  height,
  title,
  tagline,
  quality,
  centered,
  titleClassName = 'font-verse',
}: {
  src: string;
  /** Picture for the dark theme (2400x595). */
  darkSrc?: string;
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
      <BannerArt
        src={src}
        darkSrc={darkSrc}
        width={width}
        height={height}
        quality={quality}
        className="page-hero-art"
      />
      <div
        className={
          centered
            ? 'absolute inset-y-0 left-[50%] flex w-[36%] flex-col items-center justify-center pb-1 text-center'
            : 'absolute inset-y-0 start-0 flex w-[52%] flex-col justify-center pb-1 pe-3 ps-6 sm:pe-10'
        }
      >
        <h1
          className={`${titleClassName} text-2xl font-bold leading-tight text-[#202B3D] sm:text-5xl dark:text-[#F3E2B3]`}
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
            <p className="text-[0.75rem] leading-snug text-[#202B3D]/90 sm:text-lg dark:text-[#E6D5A8]">
              {tagline}
            </p>
          </>
        ) : null}
      </div>
    </section>
  );
}
