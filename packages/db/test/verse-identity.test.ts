import { describe, expect, it } from 'vitest';
import { planVerseIdentities } from '../src/corpus-import';

const existing = [
  { id: 'a', position: 1, textNorm: 'اول' },
  { id: 'b', position: 2, textNorm: 'ثان' },
  { id: 'c', position: 3, textNorm: 'ثالث' },
];

describe('planVerseIdentities', () => {
  it('keeps every id when nothing changed', () => {
    const plan = planVerseIdentities(existing, existing);
    expect(plan).toEqual({ keep: ['a', 'b', 'c'], remove: [] });
  });

  it('follows verses that moved, and creates ids only for new verses', () => {
    const plan = planVerseIdentities(existing, [
      { textNorm: 'جديد' },
      { textNorm: 'اول' },
      { textNorm: 'ثان' },
      { textNorm: 'ثالث' },
    ]);
    expect(plan).toEqual({ keep: [null, 'a', 'b', 'c'], remove: [] });
  });

  it('treats a changed verse at the same position as a correction (keeps its id)', () => {
    const plan = planVerseIdentities(existing, [
      { textNorm: 'اول' },
      { textNorm: 'ثان مصحح' },
      { textNorm: 'ثالث' },
    ]);
    expect(plan).toEqual({ keep: ['a', 'b', 'c'], remove: [] });
  });

  it('removes verses that are gone', () => {
    const plan = planVerseIdentities(existing, [{ textNorm: 'اول' }, { textNorm: 'ثالث' }]);
    expect(plan.keep).toEqual(['a', 'c']);
    expect(plan.remove).toEqual(['b']);
  });

  it('never assigns one existing id twice', () => {
    const plan = planVerseIdentities(existing, [{ textNorm: 'اول' }, { textNorm: 'اول' }]);
    expect(plan.keep).toEqual(['a', 'b']);
    expect(plan.remove).toEqual(['c']);
  });
});
