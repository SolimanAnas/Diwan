import { describe, expect, it } from 'vitest';
import {
  containsArabic,
  hasDiacritics,
  normalizeForSearch,
  phoneticKey,
  removeTatweel,
  stripDiacritics,
  toAsciiDigits,
  tokenize,
} from '../src';

// Public-domain verses used as fixtures (المتنبي، زهير بن أبي سلمى، امرؤ القيس).
const MUTANABBI_DIACRITIZED = 'الخَيْلُ وَاللَّيْلُ وَالبَيْداءُ تَعْرِفُني';
const MUTANABBI_PLAIN = 'الخيل والليل والبيداء تعرفني';
const ZUHAYR_DIACRITIZED = 'سَئِمْتُ تَكاليفَ الحَياةِ وَمَنْ يَعِشْ';

describe('stripDiacritics', () => {
  it('removes harakat, tanween, shadda and sukun but keeps every letter', () => {
    expect(stripDiacritics(MUTANABBI_DIACRITIZED)).toBe(MUTANABBI_PLAIN);
    expect(stripDiacritics('ثَمانينَ حَوْلًا')).toBe('ثمانين حولا');
    expect(stripDiacritics('اللَّعِبِ')).toBe('اللعب');
  });

  it('removes the superscript (dagger) alef', () => {
    expect(stripDiacritics('هٰذا')).toBe('هذا');
  });

  it('keeps hamza letters intact (only marks are removed)', () => {
    expect(stripDiacritics('سَئِمْتُ')).toBe('سئمت');
    expect(stripDiacritics('أَنْباءً')).toBe('أنباء');
  });

  it('composes decomposed alef + hamza before stripping, so the letter survives', () => {
    const decomposed = 'ا\u0654نباء'; // alef + combining hamza above
    expect(stripDiacritics(decomposed)).toBe('أنباء');
  });

  it('does not touch text without diacritics', () => {
    expect(stripDiacritics(MUTANABBI_PLAIN)).toBe(MUTANABBI_PLAIN);
    expect(stripDiacritics('Hello, world')).toBe('Hello, world');
  });
});

describe('hasDiacritics', () => {
  it('detects tashkeel', () => {
    expect(hasDiacritics(MUTANABBI_DIACRITIZED)).toBe(true);
    expect(hasDiacritics(MUTANABBI_PLAIN)).toBe(false);
  });

  it('is stable across repeated calls (no global regex state leaks)', () => {
    expect(hasDiacritics('قَ')).toBe(true);
    expect(hasDiacritics('قَ')).toBe(true);
    expect(hasDiacritics('ق')).toBe(false);
  });
});

describe('removeTatweel', () => {
  it('removes kashida', () => {
    expect(removeTatweel('تعرفـــني')).toBe('تعرفني');
  });
});

describe('toAsciiDigits', () => {
  it('converts Arabic-Indic and Extended Arabic-Indic digits', () => {
    expect(toAsciiDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789');
    expect(toAsciiDigits('۰۱۲۳۴۵۶۷۸۹')).toBe('0123456789');
    expect(toAsciiDigits('عام ٣٥٤ هـ')).toBe('عام 354 هـ');
  });
});

describe('normalizeForSearch', () => {
  it('makes diacritised and plain text meet on one key', () => {
    expect(normalizeForSearch(MUTANABBI_DIACRITIZED)).toBe(normalizeForSearch(MUTANABBI_PLAIN));
  });

  it('folds alef variants (أ إ آ ٱ) to bare alef', () => {
    expect(normalizeForSearch('أإآٱا')).toBe('ااااا');
    expect(normalizeForSearch('إذا الشعب')).toBe(normalizeForSearch('اذا الشعب'));
  });

  it('folds alef maqsura and teh marbuta', () => {
    expect(normalizeForSearch('على')).toBe('علي');
    expect(normalizeForSearch('الحياة')).toBe('الحياه');
  });

  it('folds hamza carriers so common spelling variants meet', () => {
    expect(normalizeForSearch('مسؤول')).toBe(normalizeForSearch('مسئول'));
    expect(normalizeForSearch('شيء')).toBe(normalizeForSearch('شيئ'));
    expect(normalizeForSearch(ZUHAYR_DIACRITIZED)).toBe('سءمت تكاليف الحياه ومن يعش');
  });

  it('folds Persian letter forms to Arabic', () => {
    expect(normalizeForSearch('کتاب')).toBe('كتاب');
    expect(normalizeForSearch('علی')).toBe('علي');
  });

  it('removes tatweel and invisible formatting characters', () => {
    expect(normalizeForSearch('تعرفـــني')).toBe('تعرفني');
    expect(normalizeForSearch('\u200Fالخيل\u200C والليل\uFEFF')).toBe('الخيل والليل');
    expect(normalizeForSearch('\u202Bالقلم\u202C')).toBe('القلم');
  });

  it('decomposes presentation forms and ligatures (text copied from old PDFs)', () => {
    expect(normalizeForSearch('ﻻ')).toBe('لا');
    expect(normalizeForSearch('ﺍﻟﻘﻠﻢ')).toBe('القلم');
  });

  it('turns punctuation and verse separators into single spaces', () => {
    expect(normalizeForSearch('قفا نبك، من ذكرى حبيب؟ ومنزل!')).toBe('قفا نبك من ذكري حبيب ومنزل');
    expect(normalizeForSearch('على قدر أهل العزم *** تأتي العزائم')).toBe(
      'علي قدر اهل العزم تاتي العزاءم',
    );
    expect(normalizeForSearch('«السيف» … (أصدق)')).toBe('السيف اصدق');
  });

  it('normalises digits and lowercases Latin text', () => {
    expect(normalizeForSearch('Verse ١٢ ABC')).toBe('verse 12 abc');
  });

  it('collapses whitespace and trims', () => {
    expect(normalizeForSearch('  الخيل \n\t  والليل  ')).toBe('الخيل والليل');
  });

  it('returns an empty string for empty or symbol-only input', () => {
    expect(normalizeForSearch('')).toBe('');
    expect(normalizeForSearch(' ،؛؟ … *** ')).toBe('');
    expect(normalizeForSearch('َُِّ')).toBe('');
  });

  it('is idempotent', () => {
    const samples = [
      MUTANABBI_DIACRITIZED,
      ZUHAYR_DIACRITIZED,
      'وَما نَيْلُ المَطالِبِ بِالتَّمَنّي',
      'ﻻ إله',
      'مسؤولٌ ١٢٣ – «اختبار»',
    ];
    for (const sample of samples) {
      const once = normalizeForSearch(sample);
      expect(normalizeForSearch(once)).toBe(once);
    }
  });

  it('never leaves Arabic diacritics, tatweel or format characters in its output (fuzz)', () => {
    // Deterministic pseudo-random strings drawn from the whole Arabic block plus
    // spaces, punctuation and invisible characters.
    const pool: string[] = [' ', '،', '.', '*', '\u200F', '\u200C', '\uFEFF', 'ـ'];
    for (let code = 0x0600; code <= 0x06ff; code += 1) pool.push(String.fromCodePoint(code));
    let seed = 42;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed;
    };
    const forbidden = /[ً-ٰٟـ\u200B-\u200F\uFEFF]/u;
    for (let i = 0; i < 500; i += 1) {
      let sample = '';
      const length = 1 + (next() % 40);
      for (let j = 0; j < length; j += 1) sample += pool[next() % pool.length];
      const normalized = normalizeForSearch(sample);
      expect(normalized).not.toMatch(forbidden);
      expect(normalizeForSearch(normalized)).toBe(normalized);
      expect(normalized).toBe(normalized.trim());
    }
  });
});

describe('tokenize', () => {
  it('splits normalised text into words', () => {
    expect(tokenize('السَّيْفُ أَصْدَقُ أَنْباءً مِنَ الكُتُبِ')).toEqual([
      'السيف',
      'اصدق',
      'انباء',
      'من',
      'الكتب',
    ]);
  });

  it('returns no tokens for empty input', () => {
    expect(tokenize('   ')).toEqual([]);
  });
});

describe('phoneticKey', () => {
  it("tolerates elongation (ishba') and alef of itlaq at word ends", () => {
    // Reciters lengthen final vowels; ASR often writes them as letters.
    expect(phoneticKey('بسقط اللوى بين الدخول فحومل')).toBe(
      phoneticKey('بسقط اللوى بين الدخول فحوملي'),
    );
    expect(phoneticKey('ولكن تؤخذ الدنيا غلابا')).toBe(phoneticKey('ولكن تؤخذ الدنيا غلاب'));
  });

  it('merges consonants commonly confused by accents and ASR', () => {
    expect(phoneticKey('الضلال')).toBe(phoneticKey('الظلال'));
    expect(phoneticKey('ثمانين')).toBe(phoneticKey('سمانين'));
    expect(phoneticKey('ذكرى')).toBe(phoneticKey('زكرى'));
    expect(phoneticKey('الصيف')).toBe(phoneticKey('السيف'));
  });

  it('ignores hamza, which is often elided in recitation', () => {
    expect(phoneticKey('يسأم')).toBe(phoneticKey('يسام'));
    expect(phoneticKey('سئمت')).toBe(phoneticKey('سمت'));
  });

  it('still distinguishes clearly different words', () => {
    expect(phoneticKey('القلم')).not.toBe(phoneticKey('العلم'));
    expect(phoneticKey('ضرب')).not.toBe(phoneticKey('درب'));
    expect(phoneticKey('الخيل')).not.toBe(phoneticKey('الليل'));
  });

  it('never produces empty words and is idempotent', () => {
    for (const sample of ['ي', 'وا', 'أبو', 'علوي', 'في حده الحد', 'ء ء']) {
      const key = phoneticKey(sample);
      if (key !== '') expect(key.split(' ')).not.toContain('');
      expect(phoneticKey(key)).toBe(key);
    }
  });
});

describe('containsArabic', () => {
  it('detects Arabic letters', () => {
    expect(containsArabic('hello')).toBe(false);
    expect(containsArabic('hello مرحبا')).toBe(true);
    expect(containsArabic('١٢٣')).toBe(false);
  });
});
