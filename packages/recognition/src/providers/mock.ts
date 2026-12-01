import type { AudioClip, RecognitionOutput, SpeechRecognizer } from '../types';

/**
 * Development stand-in: it hears nothing. Every clip comes back as an empty
 * transcript with zero confidence, so the player types what they recited.
 * This keeps the whole voice flow (record → upload → transcribe → match →
 * validate) exercisable without a provider, and without ever pretending to
 * have understood speech.
 */
export class MockRecognizer implements SpeechRecognizer {
  readonly id = 'mock';
  readonly model = 'mock-silent-1';
  readonly isMock = true;

  async transcribe(clip: AudioClip): Promise<RecognitionOutput> {
    return {
      text: '',
      confidence: 0,
      raw: { mock: true, bytes: clip.bytes.byteLength, mimeType: clip.mimeType },
    };
  }
}
