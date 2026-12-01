import { describe, expect, it } from 'vitest';
import {
  FixtureRecognizer,
  MockRecognizer,
  characterErrors,
  evaluate,
  percentile,
  pooledRate,
  sequenceDistance,
  sha256,
  wordErrors,
  type EvaluationManifest,
  type Identify,
} from '../src';

describe('metrics', () => {
  it('computes edit distance over sequences', () => {
    expect(sequenceDistance([...'كتاب'], [...'كتب'])).toBe(1);
    expect(sequenceDistance(['a', 'b'], [])).toBe(2);
    expect(sequenceDistance([], ['a'])).toBe(1);
  });

  it('ignores diacritics, hamza forms and punctuation', () => {
    expect(characterErrors('قِفا نَبْكِ مِنْ ذِكْرى', 'قفا نبك من ذكرى')).toEqual({
      edits: 0,
      length: 15,
    });
    expect(wordErrors('إِذا الشَّعْبُ يَوْمًا', 'اذا الشعب يوما.')).toEqual({ edits: 0, length: 3 });
  });

  it('counts substitutions, insertions and deletions of words', () => {
    expect(wordErrors('على قدر أهل العزم', 'على قدر العزم تأتي')).toEqual({ edits: 2, length: 4 });
  });

  it('pools rates over items and handles empty input', () => {
    expect(
      pooledRate([
        { edits: 1, length: 10 },
        { edits: 3, length: 10 },
      ]),
    ).toBe(0.2);
    expect(pooledRate([])).toBeNull();
  });

  it('takes nearest-rank percentiles', () => {
    expect(percentile([5, 1, 3, 2, 4], 50)).toBe(3);
    expect(percentile([5, 1, 3, 2, 4], 95)).toBe(5);
    expect(percentile([], 50)).toBeNull();
  });
});

const V1 = '00000000-0000-4000-8000-000000000001';
const V2 = '00000000-0000-4000-8000-000000000002';

const manifest: EvaluationManifest = {
  name: 'unit',
  consent: 'synthetic test data, no recordings',
  items: [
    { id: 'exact', audio: 'a', reference: 'قفا نبك من ذكرى حبيب ومنزل', verseId: V1 },
    { id: 'misheard', audio: 'b', reference: 'على قدر أهل العزم تأتي العزائم', verseId: V2 },
    { id: 'original', audio: 'c', reference: 'بيت من نظمي', verseId: null },
    { id: 'broken', audio: 'd', reference: 'نص', verseId: V1 },
  ],
};

const clips: Record<string, Uint8Array> = {
  a: new Uint8Array([1]),
  b: new Uint8Array([2]),
  c: new Uint8Array([3]),
};

// Pretend matcher: knows two verses by their first word.
const identify: Identify = async (text) => {
  if (text.startsWith('قفا')) return { decision: 'verified', ranked: [V1, V2] };
  if (text.startsWith('على')) return { decision: 'likely', ranked: [V1, V2] };
  if (text.startsWith('بيت')) return { decision: 'verified', ranked: [V2] };
  return { decision: 'none', ranked: [] };
};

describe('evaluate', () => {
  it('scores transcription, identification, false attributions and errors', async () => {
    const recognizer = new FixtureRecognizer(
      new Map([
        [sha256(clips.a!), { text: 'قفا نبك من ذكرى حبيب ومنزل' }],
        [sha256(clips.b!), { text: 'على قدر اهل العزم' }],
        [sha256(clips.c!), { text: 'بيت من نظمي' }],
      ]),
    );
    let tick = 0;
    const { summary, results } = await evaluate(manifest, {
      recognizer,
      identify,
      now: () => (tick += 100),
      loadClip: async (item) => {
        const bytes = clips[item.audio];
        if (!bytes) throw new Error('missing file');
        return { bytes, mimeType: 'audio/webm', durationMs: null };
      },
    });

    expect(results.map((result) => [result.id, result.top1, result.top5])).toEqual([
      ['exact', true, true],
      ['misheard', false, true],
      ['original', false, false],
      ['broken', false, false],
    ]);
    expect(results[2]?.falseVerified).toBe(true);
    expect(results[3]?.error).toBe('missing file');
    expect(summary).toMatchObject({
      provider: 'fixture',
      items: 4,
      errors: 1,
      top1Accuracy: 0.5,
      top5Accuracy: 1,
      noMatchRate: 0,
      latencyP50Ms: 100,
    });
    expect(summary.falseVerifiedRate).toBeCloseTo(1 / 3);
    expect(summary.wer).toBeCloseTo(2 / 15);
  });

  it('shows the mock for what it is: nothing recognised', async () => {
    const { summary } = await evaluate(manifest, {
      recognizer: new MockRecognizer(),
      identify,
      loadClip: async () => ({
        bytes: new Uint8Array([0]),
        mimeType: 'audio/webm',
        durationMs: null,
      }),
    });
    expect(summary).toMatchObject({
      isMock: true,
      cer: 1,
      wer: 1,
      top1Accuracy: 0,
      noMatchRate: 1,
    });
  });
});
