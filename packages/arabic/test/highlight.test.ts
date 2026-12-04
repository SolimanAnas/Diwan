import { describe, expect, it } from 'vitest';
import { highlightSegments } from '../src';

const marks = (text: string, query: string) =>
  highlightSegments(text, query)
    .filter((s) => s.match)
    .map((s) => s.text);

describe('highlightSegments', () => {
  it('marks a plain query inside diacritised text, keeping the diacritics', () => {
    expect(marks('قِفا نَبْكِ مِنْ ذِكْرى حَبيبٍ ومَنْزِلِ', 'قفا نبك')).toEqual(['قِفا', 'نَبْكِ']);
  });

  it('folds letter variants and finds words inside prefixed forms', () => {
    expect(marks('على قَدْرِ أهلِ العَزمِ تأتي العزائمُ', 'اهل العزم')).toEqual(['أهلِ', 'العَزمِ']);
    expect(marks('بسقط اللوى بين الدخول فحومل', 'لوي')).toEqual(['لوى']);
  });

  it('returns the whole text unmarked when nothing matches or the query is too short', () => {
    expect(highlightSegments('قفا نبك', 'ديار')).toEqual([{ text: 'قفا نبك', match: false }]);
    expect(highlightSegments('قفا نبك', 'ق')).toEqual([{ text: 'قفا نبك', match: false }]);
  });

  it('keeps every character of the original text in order', () => {
    const text = 'أَلا هُبّي بِصَحنِكِ فَاَصبَحينا';
    expect(
      highlightSegments(text, 'صحنك')
        .map((s) => s.text)
        .join(''),
    ).toBe(text);
  });
});
