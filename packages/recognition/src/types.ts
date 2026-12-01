/** A recorded clip as the server received it. */
export interface AudioClip {
  bytes: Uint8Array;
  /** Container type, e.g. "audio/webm" (see `sniffAudioType`). */
  mimeType: string;
  /** Duration reported by the recorder, when known. */
  durationMs: number | null;
}

export interface RecognitionOutput {
  /** What the provider heard. May be empty. */
  text: string;
  /** Provider confidence 0–1, or null when the provider gives none. */
  confidence: number | null;
  /** The provider's raw response, kept for audits and evaluation. */
  raw: unknown;
}

/**
 * A speech-to-text provider. Implementations must not decide anything about
 * verses or rules: they only turn audio into text. Identification is done by
 * `@workspace/matching`, and judgement by `@workspace/duel-engine`.
 */
export interface SpeechRecognizer {
  /** Stable provider id stored with every transcript, e.g. "mock". */
  readonly id: string;
  /** Model or version string stored with every transcript. */
  readonly model: string;
  /**
   * True for development stand-ins. Their output is never presented as real
   * recognition, and the UI says so.
   */
  readonly isMock: boolean;
  /**
   * Who receives the audio outside our servers (e.g. the API host), or
   * undefined when it never leaves them. Part of what players consent to.
   */
  readonly processor?: string | undefined;
  transcribe(clip: AudioClip, signal?: AbortSignal): Promise<RecognitionOutput>;
}
