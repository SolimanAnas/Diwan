import { describe, expect, it } from 'vitest';
import { verseGlossSegments } from './verse-gloss-segments';
import { getVerseGlosses } from './verse-glossary';
import { muallaqatGlosses } from './verse-glossary-muallaqat';
import { mutanabbiGlosses } from './verse-glossary-mutanabbi';
import { recurringGlosses } from './verse-glossary-recurring';

const slug = 'antara-bin-shaddad-s2-42-113';
const sadr = 'وَإِذا الجَبانُ نَهاكَ يَومَ كَريهَةٍ';
const ajuz = 'خَوفاً عَلَيكَ مِنَ اِزدِحامِ الجَحفَلِ';

describe('contextual verse glosses', () => {
  it('uses the poem and both halves, never a homograph alone', () => {
    expect(getVerseGlosses('another-poem', sadr, ajuz)).toBeUndefined();
    expect(getVerseGlosses(slug, sadr, 'بيت مختلف فيه الجحفل')).toBeUndefined();
    expect(getVerseGlosses(slug, sadr, null)).toBeUndefined();
    expect(getVerseGlosses(slug, sadr, ajuz)).toHaveLength(2);
    expect(
      getVerseGlosses(slug, 'وإذا الجبان نهاك يوم كريهة', 'خوفا عليك من ازدحام الجحفل'),
    ).toEqual(getVerseGlosses(slug, sadr, ajuz));
  });

  it('preserves the original vocalized text, spacing and punctuation', () => {
    const original = 'يَومَ كَرِيهَةٍ،  الكَرِيهَةُ … الجَحفَلِ!';
    const glosses = getVerseGlosses(slug, sadr, ajuz)!;
    const segments = verseGlossSegments(original, glosses, 'sadr');
    expect(segments.map((segment) => segment.text).join('')).toBe(original);
    expect(segments.filter((segment) => segment.gloss).map((segment) => segment.text)).toEqual([
      'يَومَ كَرِيهَةٍ',
    ]);
    expect(verseGlossSegments(ajuz, glosses, 'ajuz').find((segment) => segment.gloss)?.text).toBe(
      'الجَحفَلِ',
    );
  });
});

it('chooses the longest phrase and never joins words across punctuation', () => {
  const sadr = 'قِفا نَبْكِ مِنْ ذِكْرى حَبيبٍ وَمَنْزِلِ';
  const ajuz = 'بِسِقْطِ اللِّوى بَيْنَ الدَّخولِ فَحَوْمَلِ';
  const [phrase] = getVerseGlosses('imru-al-qays-muallaqa', sadr, ajuz)!.filter(
    (gloss) => gloss.half === 'ajuz',
  );
  expect(phrase?.surface).toBe('بسقط اللوى');
  const short = { ...phrase!, surface: 'بسقط' };
  const text = 'بِسِقْطِ  اللِّوى، بِسِقْطِ، اللِّوى';
  const segments = verseGlossSegments(text, [short, phrase!], 'ajuz');
  expect(segments.map(({ text }) => text).join('')).toBe(text);
  expect(segments.filter(({ gloss }) => gloss).map(({ text, gloss }) => [text, gloss])).toEqual([
    ['بِسِقْطِ  اللِّوى', phrase],
    ['بِسِقْطِ', short],
  ]);
});

for (const [poem, verses] of [...muallaqatGlosses, ...mutanabbiGlosses, ...recurringGlosses]) {
  it(`attaches every new note to its complete verse in ${poem}`, () => {
    const contexts = new Set<string>();
    for (const { sadr, ajuz, glosses } of verses) {
      expect(contexts.has(sadr + '\n' + ajuz)).toBe(false);
      contexts.add(sadr + '\n' + ajuz);
      expect(getVerseGlosses(poem, sadr, ajuz)).toEqual(expect.arrayContaining(glosses));
      expect(getVerseGlosses(poem, sadr, 'شطر من رواية أخرى')).toBeUndefined();
      for (const half of ['sadr', 'ajuz'] as const) {
        const text = half === 'sadr' ? sadr : ajuz;
        const segments = verseGlossSegments(text, glosses, half);
        expect(segments.map((segment) => segment.text).join('')).toBe(text);
        const annotations = segments.flatMap(({ gloss }) => (gloss ? [gloss.surface] : []));
        expect(annotations.sort()).toEqual(
          glosses
            .filter((gloss) => gloss.half === half)
            .map((gloss) => gloss.surface)
            .sort(),
        );
      }
    }
  });
}

it('covers all 77 verses in Diwan’s Imru’ al-Qays edition with visible notes', async () => {
  const { readFileSync } = await import('node:fs');
  const corpus = JSON.parse(
    readFileSync(
      new URL('../../../../packages/db/seed/corpus/classical-seed.json', import.meta.url),
      'utf8',
    ),
  ) as { poems: { key: string; verses: { sadr: string; ajuz: string }[] }[] };
  const poem = corpus.poems.find(({ key }) => key === 'imru-al-qays-muallaqa');
  expect(poem?.verses).toHaveLength(77);
  let count = 0;
  for (const { sadr, ajuz } of poem!.verses) {
    const glosses = getVerseGlosses(poem!.key, sadr, ajuz) ?? [];
    expect(glosses.length).toBeGreaterThan(0);
    const segments = [
      ...verseGlossSegments(sadr, glosses, 'sadr'),
      ...verseGlossSegments(ajuz, glosses, 'ajuz'),
    ];
    expect(new Set(segments.flatMap(({ gloss }) => (gloss ? [gloss] : [])))).toEqual(
      new Set(glosses),
    );
    count += glosses.length;
  }
  expect(count).toBe(114);
});

it('covers every verse in the other nine Mu’allaqat in Diwan’s editions', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const dir = new URL('../../../../packages/db/seed/corpus/', import.meta.url);
  const poems = readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .flatMap((file) => {
      const corpus = JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as {
        poems: { key: string; verses: { sadr: string; ajuz: string }[] }[];
      };
      return corpus.poems;
    });
  for (const [slug, expectedVerses] of [
    ['tarafa-muallaqa', 120],
    ['zuhayr-muallaqa', 62],
    ['antara-muallaqa', 75],
    ['labid-muallaqa', 88],
    ['nabigha-muallaqa', 50],
    ['abid-muallaqa', 46],
    ['amr-bin-kulthum-muallaqa', 103],
    ['harith-muallaqa', 82],
    ['al-asha-muallaqa', 66],
  ] as const) {
    const poem = poems.find(({ key }) => key === slug);
    expect(poem?.verses).toHaveLength(expectedVerses);
    for (const { sadr, ajuz } of poem!.verses) {
      const glosses = getVerseGlosses(slug, sadr, ajuz) ?? [];
      expect(glosses.length).toBeGreaterThan(0);
      const segments = [
        ...verseGlossSegments(sadr, glosses, 'sadr'),
        ...verseGlossSegments(ajuz, glosses, 'ajuz'),
      ];
      expect(new Set(segments.flatMap(({ gloss }) => (gloss ? [gloss] : [])))).toEqual(
        new Set(glosses),
      );
    }
  }
});

it('attaches all 60 notes in the three additional al-Mutanabbi readers', async () => {
  const { mutanabbiSecondGlosses } = await import('./verse-glossary-mutanabbi-second');
  expect(mutanabbiSecondGlosses.map(([, verses]) => verses.length)).toEqual([46, 10, 4]);
  for (const [slug, verses] of mutanabbiSecondGlosses) {
    for (const { sadr, ajuz, glosses } of verses) {
      expect(getVerseGlosses(slug, sadr, ajuz)).toEqual(glosses);
      expect(getVerseGlosses(slug, sadr, 'شطر من رواية أخرى')).toBeUndefined();
      for (const half of ['sadr', 'ajuz'] as const) {
        const text = half === 'sadr' ? sadr : ajuz;
        const segments = verseGlossSegments(text, glosses, half);
        expect(segments.map((segment) => segment.text).join('')).toBe(text);
        expect(new Set(segments.flatMap(({ gloss }) => (gloss ? [gloss] : [])))).toEqual(
          new Set(glosses.filter((gloss) => gloss.half === half)),
        );
      }
    }
  }
});

it('attaches all 31 notes in the three classical excerpts', async () => {
  const { classicExcerptGlosses } = await import('./verse-glossary-classics');
  expect(classicExcerptGlosses.map(([, verses]) => verses.length)).toEqual([13, 9, 9]);
  for (const [slug, verses] of classicExcerptGlosses) {
    for (const { sadr, ajuz, glosses } of verses) {
      expect(getVerseGlosses(slug, sadr, ajuz)).toEqual(glosses);
      expect(getVerseGlosses(slug, sadr, 'شطر من رواية أخرى')).toBeUndefined();
      for (const half of ['sadr', 'ajuz'] as const) {
        const text = half === 'sadr' ? sadr : ajuz;
        const segments = verseGlossSegments(text, glosses, half);
        expect(segments.map((segment) => segment.text).join('')).toBe(text);
        expect(new Set(segments.flatMap(({ gloss }) => (gloss ? [gloss] : [])))).toEqual(
          new Set(glosses.filter((gloss) => gloss.half === half)),
        );
      }
    }
  }
});

it('binds all 62 new meanings to exactly one expression in each verse', async () => {
  const { buhturiExcerptGlosses } = await import('./verse-glossary-buhturi-suntu-nafsi');
  const { ibnZaydunExcerptGlosses } = await import('./verse-glossary-ibn-zaydun-nuniyya');
  const { shabbiExcerptGlosses } = await import('./verse-glossary-shabbi-iradat-al-hayat');
  const batches = [
    ['buhturi-suntu-nafsi', buhturiExcerptGlosses],
    ['ibn-zaydun-nuniyya', ibnZaydunExcerptGlosses],
    ['shabbi-iradat-al-hayat', shabbiExcerptGlosses],
  ] as const;
  expect(batches.map(([, verses]) => verses.length)).toEqual([43, 11, 8]);

  for (const [slug, verses] of batches) {
    for (const { sadr, ajuz, glosses } of verses) {
      expect(glosses).toHaveLength(1);
      expect(getVerseGlosses(slug, sadr, ajuz)).toEqual(glosses);
      expect(getVerseGlosses(slug, sadr, 'شطر من رواية أخرى')).toBeUndefined();
      for (const half of ['sadr', 'ajuz'] as const) {
        const text = half === 'sadr' ? sadr : ajuz;
        const segments = verseGlossSegments(text, glosses, half);
        expect(segments.map((segment) => segment.text).join('')).toBe(text);
        expect(segments.flatMap(({ gloss }) => (gloss ? [gloss] : []))).toEqual(
          glosses.filter((gloss) => gloss.half === half),
        );
      }
    }
  }
});

it('renders a single tappable note per verse in the three elegies without changing the text', async () => {
  const { ibnAlRumiElegyGlosses } = await import('./verse-glossary-ibn-al-rumi-bukaoukuma');
  const { khansaElegyGlosses } = await import('./verse-glossary-al-khansa-s2-16-26');
  const { maarriElegyGlosses } = await import('./verse-glossary-maarri-ghayr-mujdin');
  const batches = [
    ['ibn-al-rumi-bukaoukuma', ibnAlRumiElegyGlosses],
    ['al-khansa-s2-16-26', khansaElegyGlosses],
    ['maarri-ghayr-mujdin', maarriElegyGlosses],
  ] as const;
  expect(batches.map(([, verses]) => verses.length)).toEqual([41, 36, 64]);

  for (const [slug, verses] of batches) {
    for (const { sadr, ajuz, glosses } of verses) {
      expect(glosses).toHaveLength(1);
      expect(getVerseGlosses(slug, sadr, ajuz)).toEqual(glosses);
      expect(getVerseGlosses(slug, 'شطر من رواية أخرى', ajuz)).toBeUndefined();
      for (const half of ['sadr', 'ajuz'] as const) {
        const text = half === 'sadr' ? sadr : ajuz;
        const rendered = verseGlossSegments(text, glosses, half);
        expect(rendered.map((segment) => segment.text).join('')).toBe(text);
        expect(rendered.flatMap(({ gloss }) => (gloss ? [gloss] : []))).toEqual(
          glosses.filter((gloss) => gloss.half === half),
        );
      }
    }
  }
});

it('covers Hatim and Ka’b without replacing the earlier gloss in Banat Suad', async () => {
  const { hatimGlosses } = await import('./verse-glossary-hatim-amawi-qad-tala');
  const { kabFullGlosses } = await import('./verse-glossary-kab-banat-suad');
  const batches = [
    ['hatim-amawi-qad-tala', hatimGlosses],
    ['kab-banat-suad', kabFullGlosses],
  ] as const;
  expect(batches.map(([, verses]) => verses.length)).toEqual([20, 58]);
  for (const [slug, verses] of batches) {
    const keys = new Set<string>();
    for (const { sadr, ajuz, glosses } of verses) {
      const key = JSON.stringify([sadr, ajuz]);
      expect(keys.has(key)).toBe(false);
      keys.add(key);
      expect(getVerseGlosses(slug, sadr, ajuz)).toEqual(glosses);
      expect(getVerseGlosses(slug, sadr, 'شطر من رواية أخرى')).toBeUndefined();
      for (const half of ['sadr', 'ajuz'] as const) {
        const text = half === 'sadr' ? sadr : ajuz;
        const rendered = verseGlossSegments(text, glosses, half);
        expect(rendered.map(({ text }) => text).join('')).toBe(text);
        expect(rendered.flatMap(({ gloss }) => (gloss ? [gloss] : []))).toEqual(
          glosses.filter((gloss) => gloss.half === half),
        );
      }
    }
  }
  const existing = recurringGlosses.find(([slug]) => slug === 'kab-banat-suad')?.[1][0];
  expect(existing).toBeDefined();
  expect(getVerseGlosses('kab-banat-suad', existing!.sadr, existing!.ajuz)).toEqual(
    existing!.glosses,
  );
});

it('renders all 105 newly sourced annotations without changing any verse wording', async () => {
  const { lamiyyaGlosses } = await import('./verse-glossary-shanfara-lamiyyat-al-arab');
  const { abuNuwasGlosses } = await import('./verse-glossary-abu-nuwas-da-anka-lawmi');
  const { abuAlAtahiyahGlosses } = await import('./verse-glossary-abu-al-atahiya-s2-23-437');
  const batches = [
    ['shanfara-lamiyyat-al-arab', lamiyyaGlosses],
    ['abu-nuwas-da-anka-lawmi', abuNuwasGlosses],
    ['abu-al-atahiya-s2-23-437', abuAlAtahiyahGlosses],
  ] as const;

  expect(batches.map(([, verses]) => verses.length)).toEqual([69, 12, 24]);
  for (const [slug, verses] of batches) {
    for (const { sadr, ajuz, glosses } of verses) {
      expect(glosses).toHaveLength(1);
      expect(getVerseGlosses(slug, sadr, ajuz)).toEqual(glosses);
      expect(getVerseGlosses(slug, sadr, 'شطر مختلف')).toBeUndefined();
      for (const half of ['sadr', 'ajuz'] as const) {
        const text = half === 'sadr' ? sadr : ajuz;
        const rendered = verseGlossSegments(text, glosses, half);
        expect(rendered.map(({ text }) => text).join('')).toBe(text);
        expect(rendered.flatMap(({ gloss }) => (gloss ? [gloss] : []))).toEqual(
          glosses.filter((gloss) => gloss.half === half),
        );
      }
    }
  }
});

it('keeps both halves intact while rendering 90 new contextual meanings', async () => {
  const { ibnAlFaridGlosses } = await import('./verse-glossary-ibn-al-farid-qalbi-yuhaddithuni');
  const { bashsharGlosses } = await import('./verse-glossary-bashshar-daaka-al-hubb');
  const { shafiiQasaGlosses } = await import('./verse-glossary-shafii-walamma-qasa-qalbi');
  const batches = [
    ['ibn-al-farid-qalbi-yuhaddithuni', ibnAlFaridGlosses],
    ['bashshar-daaka-al-hubb', bashsharGlosses],
    ['shafii-walamma-qasa-qalbi', shafiiQasaGlosses],
  ] as const;

  expect(batches.map(([, verses]) => verses.length)).toEqual([51, 27, 12]);
  for (const [slug, verses] of batches) {
    for (const { sadr, ajuz, glosses } of verses) {
      expect(glosses).toHaveLength(1);
      expect(getVerseGlosses(slug, sadr, ajuz)).toEqual(glosses);
      expect(getVerseGlosses(slug, sadr, 'شطر آخر')).toBeUndefined();
      for (const half of ['sadr', 'ajuz'] as const) {
        const text = half === 'sadr' ? sadr : ajuz;
        const rendered = verseGlossSegments(text, glosses, half);
        expect(rendered.map(({ text }) => text).join('')).toBe(text);
        expect(rendered.flatMap(({ gloss }) => (gloss ? [gloss] : []))).toEqual(
          glosses.filter((gloss) => gloss.half === half),
        );
      }
    }
  }
});

it('binds all 84 language and teaching meanings without changing the text', async () => {
  const { hafizLanguageGlosses } = await import('./verse-glossary-hafiz-ibrahim-s2-126-160');
  const { shawqiTeacherGlosses } = await import('./verse-glossary-shawqi-qum-lil-muallim');
  const batches = [
    ['hafiz-ibrahim-s2-126-160', hafizLanguageGlosses],
    ['shawqi-qum-lil-muallim', shawqiTeacherGlosses],
  ] as const;

  expect(batches.map(([, verses]) => verses.length)).toEqual([18, 66]);
  for (const [slug, verses] of batches) {
    for (const { sadr, ajuz, glosses } of verses) {
      expect(glosses).toHaveLength(1);
      expect(getVerseGlosses(slug, sadr, ajuz)).toEqual(glosses);
      expect(getVerseGlosses(slug, 'شطر آخر', ajuz)).toBeUndefined();
      for (const half of ['sadr', 'ajuz'] as const) {
        const text = half === 'sadr' ? sadr : ajuz;
        const rendered = verseGlossSegments(text, glosses, half);
        expect(rendered.map(({ text }) => text).join('')).toBe(text);
        expect(rendered.flatMap(({ gloss }) => (gloss ? [gloss] : []))).toEqual(
          glosses.filter((gloss) => gloss.half === half),
        );
      }
    }
  }
});

it('renders 46 new contextual notes for Jarir, Ibn Khafaja and Ibn Nubata', async () => {
  const { jarirFarewellGlosses } = await import('./verse-glossary-jarir-ban-al-khalit');
  const { ibnKhafajaLongingGlosses } =
    await import('./verse-glossary-ibn-khafaja-ajabtu-wa-qad-nada');
  const { ibnNubataLoveGlosses } = await import('./verse-glossary-ibn-nubata-ajabtu-munadi');
  const batches = [
    ['jarir-ban-al-khalit', jarirFarewellGlosses],
    ['ibn-khafaja-ajabtu-wa-qad-nada', ibnKhafajaLongingGlosses],
    ['ibn-nubata-ajabtu-munadi', ibnNubataLoveGlosses],
  ] as const;

  expect(batches.map(([, verses]) => verses.length)).toEqual([8, 10, 28]);
  for (const [slug, verses] of batches) {
    for (const { sadr, ajuz, glosses } of verses) {
      expect(glosses).toHaveLength(1);
      expect(getVerseGlosses(slug, sadr, ajuz)).toEqual(glosses);
      expect(getVerseGlosses(slug, sadr, 'رواية أخرى')).toBeUndefined();
      for (const half of ['sadr', 'ajuz'] as const) {
        const text = half === 'sadr' ? sadr : ajuz;
        const rendered = verseGlossSegments(text, glosses, half);
        expect(rendered.map(({ text }) => text).join('')).toBe(text);
        expect(rendered.flatMap(({ gloss }) => (gloss ? [gloss] : []))).toEqual(
          glosses.filter((gloss) => gloss.half === half),
        );
      }
    }
  }
});
