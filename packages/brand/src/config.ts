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

/**
 * The three themes of the web app. `accent` is decorative gold (borders, ornaments;
 * too pale for small text), `selected` is the highlighted surface (active tab, chosen row).
 * Text on `paper`, `surface` and `selected` always reaches WCAG AA (see the brand tests).
 */
export interface AppThemeTokens extends ThemeTokens {
  readonly accent: string;
  readonly selected: string;
}

export type AppThemeName = 'warm' | 'light' | 'dark';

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
  /** The older two-theme palette; still read by apps/pages. The web app uses `themes`. */
  readonly colors: { readonly light: ThemeTokens; readonly dark: ThemeTokens };
  /** Warm (the default), Light and Dark: the web app's theme system. */
  readonly themes: Readonly<Record<AppThemeName, AppThemeTokens>>;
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
  name: 'ديوان',
  nameLatin: 'Diwan',
  tagline: 'اقرأ الشعر، وألقِه، وساجِل به.',
  description:
    'ديوانٌ للشعر العربي الفصيح: تقرأ فيه القصائد بنسبتها الموثّقة، وتنشر أبياتك، وتساجل غيرك بصوتك.',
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
  themes: {
    warm: {
      paper: '#F5EFDF',
      surface: '#FFFCF3',
      ink: '#202B3D',
      inkSoft: '#66624F',
      line: '#E4D9C3',
      rubric: '#7A5A1E',
      gilt: '#7A5A1E',
      action: '#202B3D',
      onAction: '#FFFCF3',
      danger: '#A3352B',
      success: '#1F6B45',
      focus: '#2D4FB8',
      accent: '#A7803F',
      selected: '#E9DEC7',
    },
    light: {
      paper: '#F7F8FA',
      surface: '#FFFFFF',
      ink: '#202B3D',
      inkSoft: '#666D79',
      line: '#E4E7ED',
      rubric: '#7A5A1E',
      gilt: '#7A5A1E',
      action: '#202B3D',
      onAction: '#FFFFFF',
      danger: '#A3352B',
      success: '#1F6B45',
      focus: '#2D4FB8',
      accent: '#A7803F',
      selected: '#EDF0F5',
    },
    dark: {
      paper: '#11182B',
      surface: '#192239',
      ink: '#F0EDE5',
      inkSoft: '#A6ADBE',
      line: '#2B3550',
      rubric: '#C5A15A',
      gilt: '#C5A15A',
      action: '#F0EDE5',
      onAction: '#11182B',
      danger: '#EE8A78',
      success: '#7FCFA5',
      focus: '#8FA8F5',
      accent: '#C5A15A',
      selected: '#302B40',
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
