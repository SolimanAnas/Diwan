import Image from 'next/image';
import type { CSSProperties } from 'react';

/**
 * The top of the home page: a full-width desert scene (day sky, or night sky in
 * the dark theme) that runs up behind the header and fades into the page.
 * Only the picture for the active theme is downloaded (see .home-hero-art).
 * The header turns transparent over it (see .home-hero in globals.css).
 */
export function HomeHero({ name, tagline }: { name: string; tagline: string }) {
  const art = {
    '--hero-day': 'url(/brand/hero-banner.webp)',
    '--hero-night': 'url(/brand/hero-banner-night.webp)',
  } as CSSProperties;
  const wordmarkStyle: CSSProperties = {
    maskImage: 'url(/brand/diwan-wordmark.png)',
    WebkitMaskImage: 'url(/brand/diwan-wordmark.png)',
    maskSize: 'contain',
    WebkitMaskSize: 'contain',
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
    maskPosition: 'center',
    WebkitMaskPosition: 'center',
  };
  return (
    <section
      aria-label={name}
      className="home-hero relative isolate aspect-[2000/846] text-center sm:aspect-auto"
    >
      <div aria-hidden="true" className="home-hero-art" style={art} />
      <div className="mx-auto flex max-w-5xl flex-col items-center px-4 pt-12 pb-2 sm:pt-24 sm:pb-64">
        <p className="home-hero-name [filter:drop-shadow(0_1px_14px_rgb(255_255_255_/_0.55))] dark:[filter:drop-shadow(0_2px_12px_rgb(0_0_0_/_0.45))]">
          {/* Light theme: the navy and gold wordmark. Dark theme: the one-colour wordmark in the header ink. */}
          <Image
            src="/brand/diwan-wordmark-color.png"
            alt=""
            aria-hidden="true"
            width={900}
            height={516}
            className="block h-14 w-auto dark:hidden sm:h-32"
          />
          <span
            aria-hidden="true"
            className="hidden h-14 aspect-[961/823] bg-current sm:h-32 dark:block"
            style={wordmarkStyle}
          />
          <span className="sr-only">{name}</span>
        </p>
        <p className="home-hero-tagline mt-1 text-balance text-sm font-medium sm:mt-2 sm:text-xl">
          {tagline}
        </p>
      </div>
    </section>
  );
}
