import { describe, expect, it } from 'vitest';
import { firstLetter, letterClass, sameLetter, splitVerse } from '../src';

describe('letterClass / sameLetter', () => {
  it('treats every hamza and alef form as alef', () => {
    for (const letter of ['ا', 'أ', 'إ', 'آ', 'ٱ', 'ء']) {
      expect(letterClass(letter)).toBe('ا');
    }
    expect(sameLetter('أ', 'إ')).toBe(true);
  });

  it('treats alef maqsura as yeh and teh marbuta as heh', () => {
    expect(sameLetter('ى', 'ي')).toBe(true);
    expect(sameLetter('ة', 'ه')).toBe(true);
  });

  it('keeps distinct letters distinct', () => {
    expect(sameLetter('س', 'ص')).toBe(false);
    expect(sameLetter('ق', 'ك')).toBe(false);
    expect(sameLetter('ت', 'ة')).toBe(false);
  });
});

describe('firstLetter', () => {
  it('returns the first letter with its comparison class', () => {
    expect(firstLetter('قِفا نَبْكِ مِنْ ذِكْرى حَبيبٍ وَمَنْزِلِ')).toEqual({
      written: 'ق',
      letter: 'ق',
    });
    expect(firstLetter('إِذا الشَّعْبُ يَوْمًا أَرادَ الحَياةَ')).toEqual({
      written: 'إ',
      letter: 'ا',
    });
  });

  it('skips punctuation, spaces, digits, diacritics, tatweel and invisible marks', () => {
    expect(firstLetter('  «١. \u200Fـوَما نَيْلُ')).toEqual({ written: 'و', letter: 'و' });
  });

  it('returns null when there is no Arabic letter', () => {
    expect(firstLetter('')).toBeNull();
    expect(firstLetter('123 ...')).toBeNull();
    expect(firstLetter('hello')).toBeNull();
  });
});

describe('splitVerse', () => {
  const sadr = 'على قدر أهل العزم تأتي العزائم';
  const ajuz = 'وتأتي على قدر الكرام المكارم';

  it.each([
    ['three asterisks', `${sadr} *** ${ajuz}`],
    ['two asterisks without spaces', `${sadr}**${ajuz}`],
    ['ellipsis character', `${sadr} … ${ajuz}`],
    ['three dots', `${sadr}...${ajuz}`],
    ['dash', `${sadr} - ${ajuz}`],
    ['em dash', `${sadr} — ${ajuz}`],
    ['slash', `${sadr} / ${ajuz}`],
    ['line break', `${sadr}\n${ajuz}`],
    ['tab', `${sadr}\t${ajuz}`],
  ])('splits on %s', (_label, input) => {
    expect(splitVerse(input)).toEqual({ sadr, ajuz });
  });

  it('returns the whole text as صدر when there is no separator', () => {
    expect(splitVerse(`  ${sadr}  `)).toEqual({ sadr, ajuz: null });
  });

  it('does not split on a leading separator', () => {
    expect(splitVerse(`*** ${sadr}`)).toEqual({ sadr: `*** ${sadr}`, ajuz: null });
  });
});
