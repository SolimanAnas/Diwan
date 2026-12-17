/**
 * A group's identity without an uploaded picture: its first letter on one of a few
 * deep manuscript colours, chosen from the name so a group always looks the same.
 * The colours are fixed (like the مجلس banner), so they read in both themes.
 */
const PALETTES = [
  { base: '#17203A', deep: '#2B3A66', ink: '#F1DDA6' },
  { base: '#10473E', deep: '#1E6E5F', ink: '#FADA99' },
  { base: '#5A1E2A', deep: '#86323F', ink: '#F4D9B0' },
  { base: '#3A2C5C', deep: '#5B4790', ink: '#ECDDFA' },
  { base: '#5E3B12', deep: '#8A5A21', ink: '#FBE7C2' },
  { base: '#174A63', deep: '#24708F', ink: '#D9F0F8' },
] as const;

export type GroupPalette = (typeof PALETTES)[number];

export function groupPalette(name: string): GroupPalette {
  let hash = 0;
  for (const char of name.trim()) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return PALETTES[hash % PALETTES.length]!;
}

export function groupInitial(name: string): string {
  const letters = [...name.trim()].filter((char) => /\p{L}/u.test(char));
  return letters[0] ?? '؟';
}

const SIZES = {
  sm: 'size-9 rounded-xl text-lg',
  md: 'size-14 rounded-2xl text-2xl',
  lg: 'size-20 rounded-3xl text-4xl sm:size-24 sm:text-5xl',
} as const;

export function GroupMark({
  name,
  imageUrl = null,
  size = 'md',
  className = '',
}: {
  name: string;
  /** The group's uploaded icon; the lettered mark stands in without one. */
  imageUrl?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  if (imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- our own picture route, already shrunk
      <img
        src={imageUrl}
        alt=""
        width={192}
        height={192}
        loading="lazy"
        className={`shrink-0 bg-paper object-cover ${SIZES[size]} ${className}`}
        data-testid="group-icon"
      />
    );
  }
  const palette = groupPalette(name);
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center font-verse leading-none font-bold ${SIZES[size]} ${className}`}
      style={{
        background: `linear-gradient(145deg, ${palette.deep}, ${palette.base})`,
        color: palette.ink,
      }}
    >
      {groupInitial(name)}
    </span>
  );
}

/** An eight-pointed star lattice (two squares, one turned) for the cover band. */
function latticeUrl(stroke: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44"><g fill="none" stroke="${stroke}" stroke-width="1"><rect x="13" y="13" width="18" height="18"/><rect x="13" y="13" width="18" height="18" transform="rotate(45 22 22)"/><path d="M0 22h4M40 22h4M22 0v4M22 40v4"/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** The band across the top of a group's page: its uploaded cover, or a pattern in its colours. */
export function GroupCover({
  name,
  imageUrl = null,
  className = '',
}: {
  name: string;
  imageUrl?: string | null;
  className?: string;
}) {
  if (imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- our own picture route, already shrunk
      <img
        src={imageUrl}
        alt={`غلاف مجموعة ${name}`}
        width={1500}
        height={500}
        className={`w-full bg-paper object-cover ${className}`}
        data-testid="group-cover"
      />
    );
  }
  const palette = groupPalette(name);
  return (
    <div
      aria-hidden="true"
      className={`relative overflow-hidden ${className}`}
      style={{ background: `linear-gradient(120deg, ${palette.base} 0%, ${palette.deep} 100%)` }}
    >
      <div
        className="absolute inset-0 opacity-25"
        style={{ backgroundImage: latticeUrl(palette.ink), backgroundSize: '44px 44px' }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(120% 90% at 85% 10%, ${palette.ink}33 0%, transparent 55%)`,
        }}
      />
    </div>
  );
}
