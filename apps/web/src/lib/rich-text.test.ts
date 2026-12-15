import { describe, expect, it } from 'vitest';
import { parseBlocks, parseInline, stripFormatting } from './rich-text';

describe('parseInline', () => {
  it('reads bold, italic and strike', () => {
    expect(parseInline('a **b** *c* ~~d~~')).toEqual([
      { type: 'text', text: 'a ' },
      { type: 'bold', children: [{ type: 'text', text: 'b' }] },
      { type: 'text', text: ' ' },
      { type: 'italic', children: [{ type: 'text', text: 'c' }] },
      { type: 'text', text: ' ' },
      { type: 'strike', children: [{ type: 'text', text: 'd' }] },
    ]);
  });

  it('leaves unmatched marks and stray asterisks alone', () => {
    expect(parseInline('5 * 3 و **ناقص')).toEqual([{ type: 'text', text: '5 * 3 و **ناقص' }]);
  });

  it('never produces markup from angle brackets', () => {
    expect(parseInline('<script>x</script>')).toEqual([
      { type: 'text', text: '<script>x</script>' },
    ]);
  });
});

describe('parseBlocks', () => {
  it('groups lists and quotes and splits paragraphs on blank lines', () => {
    const blocks = parseBlocks(
      'مقدمة\nسطر ثان\n\n- أ\n- ب\n\n> اقتباس\n> آخر\n\n1. واحد\n2. اثنان',
    );
    expect(blocks.map((block) => block.type)).toEqual(['paragraph', 'bullets', 'quote', 'numbers']);
    expect(blocks[1]).toMatchObject({ items: [expect.anything(), expect.anything()] });
  });

  it('reads headings', () => {
    expect(parseBlocks('## عنوان')[0]).toMatchObject({ type: 'heading' });
  });
});

describe('stripFormatting', () => {
  it('removes the marks', () => {
    expect(stripFormatting('## عنوان\n**غامق** و *مائل* و ~~مشطوب~~\n- بند')).toBe(
      'عنوان\nغامق و مائل و مشطوب\nبند',
    );
  });
});

describe('mentions in rich text', () => {
  it('turns @handle into a mention, also inside formatting', () => {
    expect(parseInline('شكرًا **@layla**')).toEqual([
      { type: 'text', text: 'شكرًا ' },
      { type: 'bold', children: [{ type: 'mention', handle: 'layla' }] },
    ]);
  });
});
