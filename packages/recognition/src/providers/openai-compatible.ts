import type { AudioClip, RecognitionOutput, SpeechRecognizer } from '../types';

export interface OpenAICompatibleOptions {
  /** Base URL up to and including the version, e.g. "https://api.example.com/v1". */
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Provider id stored with transcripts, e.g. "acme-whisper". */
  id?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

const EXTENSIONS: Readonly<Record<string, string>> = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/wav': 'wav',
};

/**
 * Adapter for services that implement the widely used
 * `POST {baseUrl}/audio/transcriptions` multipart interface (hosted APIs and
 * self-hosted Whisper-family servers alike).
 *
 * Status: covered by tests against a local stub only. It has not been run
 * against a live service, and no provider has been chosen: run the
 * evaluation harness on consented recordings before using it with players.
 */
export class OpenAICompatibleRecognizer implements SpeechRecognizer {
  readonly id: string;
  readonly model: string;
  readonly isMock = false;
  readonly processor: string;
  private readonly options: OpenAICompatibleOptions;

  constructor(options: OpenAICompatibleOptions) {
    this.options = options;
    this.id = options.id ?? 'openai-compatible';
    this.model = options.model;
    this.processor = new URL(options.baseUrl).host;
  }

  async transcribe(clip: AudioClip, signal?: AbortSignal): Promise<RecognitionOutput> {
    const { baseUrl, apiKey, model, timeoutMs = 20_000 } = this.options;
    const doFetch = this.options.fetch ?? fetch;
    const type = clip.mimeType.split(';')[0]!.trim();
    const form = new FormData();
    form.append(
      'file',
      new Blob([clip.bytes as Uint8Array<ArrayBuffer>], { type }),
      `clip.${EXTENSIONS[type] ?? 'bin'}`,
    );
    form.append('model', model);
    form.append('language', 'ar');
    form.append('response_format', 'json');
    form.append('temperature', '0');

    const timeout = AbortSignal.timeout(timeoutMs);
    const response = await doFetch(`${baseUrl.replace(/\/+$/, '')}/audio/transcriptions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}` },
      body: form,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).slice(0, 300);
      throw new Error(`Transcription failed (${response.status}): ${detail}`);
    }
    const body = (await response.json()) as { text?: unknown };
    if (typeof body.text !== 'string') throw new Error('Transcription response has no text');
    // This interface reports no calibrated confidence.
    return { text: body.text.trim(), confidence: null, raw: body };
  }
}
