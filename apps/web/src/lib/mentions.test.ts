import { describe, expect, it } from 'vitest';
import { extractMentions, MAX_MENTIONS, mentionAt, splitMentions } from './mentions';

describe('mentions', () => {
  it('finds handles in Arabic text and keeps every character around them', () => {
    expect(splitMentions('أهدي هذا البيت إلى @layla_99، وإلى @Omar.')).toEqual([
      { type: 'text', text: 'أهدي هذا البيت إلى ' },
      { type: 'mention', handle: 'layla_99' },
      { type: 'text', text: '، وإلى ' },
      { type: 'mention', handle: 'omar' },
      { type: 'text', text: '.' },
    ]);
  });

  it('accepts a handle joined to و or ف, as Arabic writes them', () => {
    expect(extractMentions('إلى @layla و@omar ف@qays')).toEqual(['layla', 'omar', 'qays']);
    expect(mentionAt('و@om', 4)).toEqual({ query: 'om', start: 1 });
  });

  it('ignores email addresses, links, too-short handles and a lone @', () => {
    for (const text of ['me@example.com', 'x.com/@layla', '@ab', 'قال: @ وحدها', '@@layla']) {
      expect(extractMentions(text)).toEqual([]);
    }
  });

  it('does not take part of a longer word as a handle', () => {
    expect(extractMentions('@abcdefghijklmnopqrstuvwxyz')).toEqual([]);
  });

  it('lists each reader once, at most MAX_MENTIONS', () => {
    expect(extractMentions('@layla و@layla و@LAYLA')).toEqual(['layla']);
    const many = Array.from({ length: 15 }, (_, i) => `@reader${i}`).join(' ');
    expect(extractMentions(many)).toHaveLength(MAX_MENTIONS);
    expect(extractMentions(null)).toEqual([]);
  });

  it('knows the handle being typed at the caret', () => {
    expect(mentionAt('شكرًا @lay', 10)).toEqual({ query: 'lay', start: 6 });
    expect(mentionAt('شكرًا @', 7)).toEqual({ query: '', start: 6 });
    expect(mentionAt('شكرًا @layla ', 13)).toBeNull();
    expect(mentionAt('me@exam', 7)).toBeNull();
  });
});
