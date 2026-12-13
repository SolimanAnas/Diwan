import type { CSSProperties } from 'react';

/**
 * The top of the home page: a full-width desert scene (day sky, or night sky in
 * the dark theme) that runs up behind the header and fades into the page.
 * Only the picture for the active theme is downloaded (see .home-hero-art).
 * The header turns transparent over it (see .home-hero in globals.css).
 */
export function HomeHero({ name }: { name: string }) {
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
      <div className="mx-auto flex max-w-5xl flex-col items-center px-4 pt-8 pb-6 sm:pt-20 sm:pb-72">
        <h1 className="home-hero-name">
          {/* One-colour wordmark in every theme: navy ink by day, gilt by night (see .home-hero-name). */}
          <span
            aria-hidden="true"
            className="block h-14 aspect-[961/823] bg-current sm:h-32"
            style={wordmarkStyle}
          />
          <span className="sr-only">{name}، مكتبة الشعر العربي</span>
        </h1>
        <p className="home-hero-tagline mt-1 text-balance text-[1.4rem] sm:mt-2 sm:text-[2.6rem]">
          عَالمٌ مِنَ الشعْرِ وَالبَيَان
        </p>
      </div>
    </section>
  );
}
