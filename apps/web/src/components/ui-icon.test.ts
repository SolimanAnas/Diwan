import { describe, expect, it } from 'vitest';
import { UI_ICON_COLS, UI_ICON_NAMES, UI_ICON_ROWS, uiIconSpriteStyle } from './ui-icon-map';

describe('ui icon atlas', () => {
  it('maps all 73 UI icons with uniform 15x5 sprite sizing and distinct positions', () => {
    expect(UI_ICON_NAMES).toHaveLength(73);
    const positions = new Set<string>();
    for (const name of UI_ICON_NAMES) {
      const style = uiIconSpriteStyle(name);
      expect(style.backgroundImage).toBe("url('/brand/ui-icons.png')");
      expect(style.backgroundSize).toBe(`${UI_ICON_COLS * 100}% ${UI_ICON_ROWS * 100}%`);
      positions.add(style.backgroundPosition);
    }
    expect(positions.size).toBe(UI_ICON_NAMES.length);
  });
});
