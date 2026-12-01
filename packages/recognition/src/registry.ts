import { MockRecognizer } from './providers/mock';
import { OpenAICompatibleRecognizer } from './providers/openai-compatible';
import type { SpeechRecognizer } from './types';

export const SPEECH_PROVIDERS = ['mock', 'openai-compatible'] as const;
export type SpeechProviderId = (typeof SPEECH_PROVIDERS)[number];

export interface RecognizerEnv {
  SPEECH_PROVIDER?: string | undefined;
  SPEECH_API_BASE_URL?: string | undefined;
  SPEECH_API_KEY?: string | undefined;
  SPEECH_MODEL?: string | undefined;
}

/**
 * Build the configured recognizer. `mock` is the default; any other provider
 * must be configured completely, or this throws rather than silently falling
 * back to the mock.
 */
export function createRecognizer(env: RecognizerEnv): SpeechRecognizer {
  const provider = env.SPEECH_PROVIDER?.trim() || 'mock';
  switch (provider) {
    case 'mock':
      return new MockRecognizer();
    case 'openai-compatible': {
      const { SPEECH_API_BASE_URL: baseUrl, SPEECH_API_KEY: apiKey, SPEECH_MODEL: model } = env;
      if (!baseUrl || !apiKey || !model) {
        throw new Error(
          'SPEECH_PROVIDER=openai-compatible needs SPEECH_API_BASE_URL, SPEECH_API_KEY and SPEECH_MODEL',
        );
      }
      return new OpenAICompatibleRecognizer({ baseUrl, apiKey, model });
    }
    default:
      throw new Error(
        `Unknown SPEECH_PROVIDER "${provider}". Expected one of: ${SPEECH_PROVIDERS.join(', ')}`,
      );
  }
}
