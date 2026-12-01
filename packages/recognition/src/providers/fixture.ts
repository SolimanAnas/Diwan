import { createHash } from 'node:crypto';
import type { AudioClip, RecognitionOutput, SpeechRecognizer } from '../types';

export function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Replays known transcripts keyed by the clip's SHA-256. For tests and for
 * checking the evaluation harness itself; never used to serve players.
 */
export class FixtureRecognizer implements SpeechRecognizer {
  readonly id = 'fixture';
  readonly model = 'fixture-1';
  readonly isMock = true;

  constructor(
    private readonly transcripts: ReadonlyMap<string, { text: string; confidence?: number }>,
  ) {}

  async transcribe(clip: AudioClip): Promise<RecognitionOutput> {
    const hit = this.transcripts.get(sha256(clip.bytes));
    return { text: hit?.text ?? '', confidence: hit?.confidence ?? null, raw: { fixture: !!hit } };
  }
}
