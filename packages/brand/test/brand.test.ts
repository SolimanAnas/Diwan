import { describe, expect, it } from 'vitest';
import { brandCssVariables, contrastRatio, defaultBrand, withOverrides } from '../src';

describe('withOverrides', () => {
  it('replaces name, latin name and tagline when provided', () => {
    const brand = withOverrides(defaultBrand, {
      name: 'اسم جديد',
      nameLatin: 'New Name',
      tagline: 'شعار',
    });
    expect(brand.name).toBe('اسم جديد');
    expect(brand.nameLatin).toBe('New Name');
    expect(brand.tagline).toBe('شعار');
    expect(brand.colors).toBe(defaultBrand.colors);
  });

  it('ignores empty or whitespace-only overrides', () => {
    const brand = withOverrides(defaultBrand, { name: '   ', tagline: '' });
    expect(brand.name).toBe(defaultBrand.name);
    expect(brand.tagline).toBe(defaultBrand.tagline);
  });
});

describe('brandCssVariables', () => {
  it('emits light tokens on :root and dark tokens for explicit and system dark', () => {
    const css = brandCssVariables(defaultBrand);
    expect(css).toContain(`:root{--brand-paper:${defaultBrand.colors.light.paper};`);
    expect(css).toContain(
      `:root[data-theme="dark"]{--brand-paper:${defaultBrand.colors.dark.paper};`,
    );
    expect(css).toContain('@media (prefers-color-scheme: dark){:root:not([data-theme="light"])');
  });

  it('rejects colours that are not 6-digit hex (prevents CSS injection from config)', () => {
    const broken = {
      ...defaultBrand,
      colors: {
        ...defaultBrand.colors,
        light: { ...defaultBrand.colors.light, ink: 'red;}body{display:none' },
      },
    };
    expect(() => brandCssVariables(broken)).toThrow(/6-digit hex/u);
  });
});

describe('contrast (WCAG AA)', () => {
  it('computes known ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });

  for (const theme of ['light', 'dark'] as const) {
    const t = defaultBrand.colors[theme];
    it(`${theme}: every text colour reaches 4.5:1 on paper and surface`, () => {
      for (const text of [t.ink, t.inkSoft, t.rubric, t.gilt, t.danger, t.success]) {
        expect(contrastRatio(text, t.paper)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(text, t.surface)).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`${theme}: action text and focus ring are clearly visible`, () => {
      expect(contrastRatio(t.onAction, t.action)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.focus, t.paper)).toBeGreaterThanOrEqual(3);
    });
  }
});
