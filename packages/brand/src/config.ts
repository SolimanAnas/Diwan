/**
 * Brand configuration — the ONLY place the product's name, tagline, colours and
 * assets are defined. Everything user-facing reads from here, so renaming or
 * re-colouring the product is a configuration change, not a code change.
 *
 * Per-deployment overrides (no code change needed):
 *   NEXT_PUBLIC_BRAND_NAME, NEXT_PUBLIC_BRAND_NAME_LATIN, NEXT_PUBLIC_BRAND_TAGLINE
 */

/** Semantic colour tokens. Each theme must define all of them. */
export interface ThemeTokens {
  /** Page background. */
  readonly paper: string;
  /** Raised surfaces: inputs, menus, sheets. */
  readonly surface: string;
  /** Primary text: the colour of ink. */
  readonly ink: string;
  /** Secondary text: captions, metadata. */
  readonly inkSoft: string;
  /** Hairlines and borders. */
  readonly line: string;
  /**
   * Rubric red — as in manuscript rubrication. Used sparingly: the hemistich
   * marker, the required letter in a duel, destructive emphasis.
   */
  readonly rubric: string;
  /** Gilt — reserved for the "verified" (موثّق) seal. */
  readonly gilt: string;
  /** Primary action background. */
  readonly action: string;
  /** Text on top of `action`. */
  readonly onAction: string;
  readonly danger: string;
  readonly success: string;
  /** Keyboard focus ring. */
  readonly focus: string;
}

export interface BrandConfig {
  /** Product name as shown to users (Arabic). */
  readonly name: string;
  /** Latin transliteration, used in places that need ASCII (e.g. email "from" names). */
  readonly nameLatin: string;
  readonly tagline: string;
  /** One or two sentences for metadata and link previews. */
  readonly description: string;
  /** How numbers are displayed: Arabic-Indic (٣٥٤) or Western (354). */
  readonly numberingSystem: 'arab' | 'latn';
  readonly colors: { readonly light: ThemeTokens; readonly dark: ThemeTokens };
  /** Public asset paths (served by the web app from /public). */
  readonly assets: {
    readonly icon: string;
    readonly iconMaskable: string;
    readonly icon192: string;
    readonly icon512: string;
    readonly appleTouchIcon: string;
  };
}

export const defaultBrand: BrandConfig = {
  // Working name only — replace when the final name is chosen.
  name: 'مجلس',
  nameLatin: 'Majlis',
  tagline: 'اقرأ الشعر، وألقِه، وساجِل به.',
  description:
    'مجلسٌ للشعر العربي الفصيح: تقرأ فيه القصائد بنسبتها الموثّقة، وتنشر أبياتك، وتساجل غيرك بصوتك.',
  numberingSystem: 'arab',
  colors: {
    light: {
      paper: '#F3F4F8',
      surface: '#FFFFFF',
      ink: '#17203A',
      inkSoft: '#565E77',
      line: '#D9DDE7',
      rubric: '#A3352B',
      gilt: '#836720',
      action: '#17203A',
      onAction: '#F3F4F8',
      danger: '#A3352B',
      success: '#1F6B45',
      focus: '#2D4FB8',
    },
    dark: {
      paper: '#0E1322',
      surface: '#161C30',
      ink: '#ECE8DE',
      inkSoft: '#A3A9BC',
      line: '#2A3250',
      rubric: '#EE8A78',
      gilt: '#D9BC6E',
      action: '#ECE8DE',
      onAction: '#0E1322',
      danger: '#EE8A78',
      success: '#7FCFA5',
      focus: '#8FA8F5',
    },
  },
  assets: {
    icon: '/brand/icon.svg',
    iconMaskable: '/brand/icon-maskable-512.png',
    icon192: '/brand/icon-192.png',
    icon512: '/brand/icon-512.png',
    appleTouchIcon: '/brand/apple-touch-icon.png',
  },
};

export interface BrandOverrides {
  readonly name?: string | undefined;
  readonly nameLatin?: string | undefined;
  readonly tagline?: string | undefined;
}

function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/** Apply per-deployment overrides on top of a base brand. */
export function withOverrides(base: BrandConfig, overrides: BrandOverrides): BrandConfig {
  return {
    ...base,
    name: nonEmpty(overrides.name) ?? base.name,
    nameLatin: nonEmpty(overrides.nameLatin) ?? base.nameLatin,
    tagline: nonEmpty(overrides.tagline) ?? base.tagline,
  };
}

/**
 * The active brand. The `process.env.NEXT_PUBLIC_*` reads are written out in full
 * on purpose: Next.js inlines them at build time only when accessed literally,
 * which keeps server and client renders consistent.
 */
export function getBrand(): BrandConfig {
  return withOverrides(defaultBrand, {
    name: process.env.NEXT_PUBLIC_BRAND_NAME,
    nameLatin: process.env.NEXT_PUBLIC_BRAND_NAME_LATIN,
    tagline: process.env.NEXT_PUBLIC_BRAND_TAGLINE,
  });
}
