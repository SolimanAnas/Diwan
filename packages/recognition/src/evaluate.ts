import { z } from 'zod';
import { characterErrors, percentile, pooledRate, wordErrors, type ErrorCount } from './metrics';
import type { AudioClip, SpeechRecognizer } from './types';

/**
 * An evaluation set: consented recordings with what was actually recited.
 * Audio paths are relative to the manifest file.
 */
export const evaluationManifestSchema = z.object({
  name: z.string().min(1),
  /** How consent was obtained, e.g. "audio_evaluation consent, policy v1". Required. */
  consent: z.string().min(10),
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        audio: z.string().min(1),
        /** Exactly what was recited (diacritics optional). */
        reference: z.string().min(1),
        /** Corpus verse id when the recitation is a corpus verse; null for other text. */
        verseId: z.string().uuid().nullable(),
        speaker: z.string().optional(),
      }),
    )
    .min(1),
});
export type EvaluationManifest = z.infer<typeof evaluationManifestSchema>;
export type EvaluationItem = EvaluationManifest['items'][number];

/** How the pipeline identified a transcript: ranked verse ids, best first. */
export interface Identification {
  decision: 'verified' | 'likely' | 'none';
  ranked: string[];
}

export type Identify = (text: string) => Promise<Identification>;

export interface ItemResult {
  id: string;
  speaker: string | null;
  reference: string;
  hypothesis: string;
  expectedVerseId: string | null;
  decision: Identification['decision'] | 'error';
  bestVerseId: string | null;
  characters: ErrorCount;
  words: ErrorCount;
  latencyMs: number;
  /** The expected verse is the best candidate (and was identified at all). */
  top1: boolean;
  /** The expected verse is among the first five candidates. */
  top5: boolean;
  /** Labelled "verified" as a verse it is not: the costliest error. */
  falseVerified: boolean;
  error: string | null;
}

export interface EvaluationSummary {
  provider: string;
  model: string;
  isMock: boolean;
  items: number;
  errors: number;
  cer: number | null;
  wer: number | null;
  /** Over items whose expected verse is in the corpus. */
  top1Accuracy: number | null;
  top5Accuracy: number | null;
  /** Corpus recitations identified as nothing. */
  noMatchRate: number | null;
  /** Share of all items labelled "verified" as the wrong verse. */
  falseVerifiedRate: number | null;
  latencyP50Ms: number | null;
  latencyP95Ms: number | null;
}

export interface EvaluationReport {
  manifest: string;
  ranAt: string;
  summary: EvaluationSummary;
  results: ItemResult[];
}

const share = (count: number, total: number) => (total === 0 ? null : count / total);

export function summarise(
  recognizer: Pick<SpeechRecognizer, 'id' | 'model' | 'isMock'>,
  results: readonly ItemResult[],
): EvaluationSummary {
  const ok = results.filter((result) => result.error === null);
  const inCorpus = ok.filter((result) => result.expectedVerseId !== null);
  const latencies = ok.map((result) => result.latencyMs);
  return {
    provider: recognizer.id,
    model: recognizer.model,
    isMock: recognizer.isMock,
    items: results.length,
    errors: results.length - ok.length,
    cer: pooledRate(ok.map((result) => result.characters)),
    wer: pooledRate(ok.map((result) => result.words)),
    top1Accuracy: share(inCorpus.filter((result) => result.top1).length, inCorpus.length),
    top5Accuracy: share(inCorpus.filter((result) => result.top5).length, inCorpus.length),
    noMatchRate: share(
      inCorpus.filter((result) => result.decision === 'none').length,
      inCorpus.length,
    ),
    falseVerifiedRate: share(ok.filter((result) => result.falseVerified).length, ok.length),
    latencyP50Ms: percentile(latencies, 50),
    latencyP95Ms: percentile(latencies, 95),
  };
}

export interface EvaluateOptions {
  recognizer: SpeechRecognizer;
  identify: Identify;
  loadClip: (item: EvaluationItem) => Promise<AudioClip>;
  now?: () => number;
}

/** Run every item through recognizer → matcher, sequentially, and score it. */
export async function evaluate(
  manifest: EvaluationManifest,
  options: EvaluateOptions,
): Promise<{ summary: EvaluationSummary; results: ItemResult[] }> {
  const now = options.now ?? (() => performance.now());
  const results: ItemResult[] = [];
  for (const item of manifest.items) {
    const base = {
      id: item.id,
      speaker: item.speaker ?? null,
      reference: item.reference,
      expectedVerseId: item.verseId,
    };
    try {
      const clip = await options.loadClip(item);
      const started = now();
      const output = await options.recognizer.transcribe(clip);
      const latencyMs = Math.round(now() - started);
      const identification = output.text.trim()
        ? await options.identify(output.text)
        : { decision: 'none' as const, ranked: [] };
      const best = identification.decision === 'none' ? null : (identification.ranked[0] ?? null);
      results.push({
        ...base,
        hypothesis: output.text,
        decision: identification.decision,
        bestVerseId: best,
        characters: characterErrors(item.reference, output.text),
        words: wordErrors(item.reference, output.text),
        latencyMs,
        top1: item.verseId !== null && best === item.verseId,
        top5: item.verseId !== null && identification.ranked.slice(0, 5).includes(item.verseId),
        falseVerified: identification.decision === 'verified' && best !== item.verseId,
        error: null,
      });
    } catch (error) {
      results.push({
        ...base,
        hypothesis: '',
        decision: 'error',
        bestVerseId: null,
        characters: { edits: 0, length: 0 },
        words: { edits: 0, length: 0 },
        latencyMs: 0,
        top1: false,
        top5: false,
        falseVerified: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { summary: summarise(options.recognizer, results), results };
}
