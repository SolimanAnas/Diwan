import Image from 'next/image';

const GLYPHS = {
  achievements: { src: '/brand/glyph-achievements.webp', width: 222, height: 256 },
  challenges: { src: '/brand/glyph-challenges.webp', width: 260, height: 256 },
  manuscripts: { src: '/brand/glyph-manuscripts.webp', width: 259, height: 256 },
  streak: { src: '/brand/glyph-streak.webp', width: 221, height: 256 },
  goals: { src: '/brand/glyph-goals.webp', width: 221, height: 256 },
  levels: { src: '/brand/glyph-levels.webp', width: 249, height: 256 },
} as const;

export type GlyphName = keyof typeof GLYPHS;

/** A small illustrated badge from the Diwan glyph set (decorative; the text beside it carries the meaning). */
export function Glyph({ name, className = 'size-7' }: { name: GlyphName; className?: string }) {
  const glyph = GLYPHS[name];
  return (
    <Image
      src={glyph.src}
      alt=""
      width={glyph.width}
      height={glyph.height}
      sizes="48px"
      className={`${className} shrink-0 object-contain`}
    />
  );
}
