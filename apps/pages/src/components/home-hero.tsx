import type { CSSProperties } from 'react';
import { withBase } from '@/lib/paths';

/**
 * The top of the home page: a full-width desert scene (day sky, or night sky in
 * the dark theme) that runs up behind the header and fades into the page.
 * Only the picture for the active theme is downloaded (see .home-hero-art).
 * The header turns transparent over it (see .home-hero in globals.css).
 */
export function HomeHero({ name, tagline }: { name: string; tagline: string }) {
  const art = {
    '--hero-day': `url(${withBase('/brand/hero-day.webp')})`,
    '--hero-night': `url(${withBase('/brand/hero-night.webp')})`,
  } as CSSProperties;
  const wordmarkUrl = `url(${withBase('/brand/diwan-wordmark.png')})`;
  const wordmarkStyle: CSSProperties = {
    maskImage: wordmarkUrl,
    WebkitMaskImage: wordmarkUrl,
    maskSize: 'contain',
    WebkitMaskSize: 'contain',
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
    maskPosition: 'center',
    WebkitMaskPosition: 'center',
  };
  return (
    <section aria-label={name} className="home-hero relative isolate text-center">
      <div aria-hidden="true" className="home-hero-art" style={art} />
      <div className="mx-auto flex max-w-5xl flex-col items-center px-4 pt-16 pb-16 sm:pt-24 sm:pb-64">
        <p className="home-hero-name [filter:drop-shadow(0_1px_14px_rgb(255_255_255_/_0.55))] dark:[filter:drop-shadow(0_2px_12px_rgb(0_0_0_/_0.45))]">
          <span
            aria-hidden="true"
            className="block h-24 aspect-[961/823] bg-current sm:h-32"
            style={wordmarkStyle}
          />
          <span className="sr-only">{name}</span>
        </p>
        <p className="home-hero-tagline mt-2 text-balance text-lg font-medium sm:text-xl">
          {tagline}
        </p>
      </div>
    </section>
  );
}
