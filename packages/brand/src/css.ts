import type { BrandConfig, ThemeTokens } from './config';

const TOKEN_TO_VARIABLE: Readonly<Record<keyof ThemeTokens, string>> = {
  paper: '--brand-paper',
  surface: '--brand-surface',
  ink: '--brand-ink',
  inkSoft: '--brand-ink-soft',
  line: '--brand-line',
  rubric: '--brand-rubric',
  gilt: '--brand-gilt',
  action: '--brand-action',
  onAction: '--brand-on-action',
  danger: '--brand-danger',
  success: '--brand-success',
  focus: '--brand-focus',
};

const HEX_RE = /^#[0-9a-f]{6}$/iu;

function declarations(tokens: ThemeTokens): string {
  return (Object.keys(TOKEN_TO_VARIABLE) as (keyof ThemeTokens)[])
    .map((key) => {
      const value = tokens[key];
      if (!HEX_RE.test(value)) {
        throw new Error(`Brand colour "${key}" must be a 6-digit hex colour, got "${value}"`);
      }
      return `${TOKEN_TO_VARIABLE[key]}:${value};`;
    })
    .join('');
}

/**
 * CSS custom properties for both themes.
 *
 * - `:root` carries the light theme.
 * - `[data-theme="dark"]` is the explicit dark choice (set before first paint).
 * - Without JavaScript, the operating-system preference still applies, unless
 *   the user explicitly picked light.
 */
export function brandCssVariables(brand: BrandConfig): string {
  const light = declarations(brand.colors.light);
  const dark = declarations(brand.colors.dark);
  return [
    `:root{${light}color-scheme:light;}`,
    `:root[data-theme="dark"]{${dark}color-scheme:dark;}`,
    `@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${dark}color-scheme:dark;}}`,
  ].join('\n');
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = channel((n >> 16) & 0xff);
  const g = channel((n >> 8) & 0xff);
  const b = channel(n & 0xff);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio between two hex colours (1–21). */
export function contrastRatio(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}
