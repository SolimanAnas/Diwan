export { AUDIO_TYPES, baseMimeType, sniffAudioType, type AudioType } from './audio';
export {
  evaluate,
  evaluationManifestSchema,
  summarise,
  type EvaluateOptions,
  type EvaluationItem,
  type EvaluationManifest,
  type EvaluationReport,
  type EvaluationSummary,
  type Identification,
  type Identify,
  type ItemResult,
} from './evaluate';
export {
  characterErrors,
  percentile,
  pooledRate,
  sequenceDistance,
  wordErrors,
  type ErrorCount,
} from './metrics';
export { FixtureRecognizer, sha256 } from './providers/fixture';
export { MockRecognizer } from './providers/mock';
export {
  OpenAICompatibleRecognizer,
  type OpenAICompatibleOptions,
} from './providers/openai-compatible';
export {
  SPEECH_PROVIDERS,
  createRecognizer,
  type RecognizerEnv,
  type SpeechProviderId,
} from './registry';
export type { AudioClip, RecognitionOutput, SpeechRecognizer } from './types';
export {
  LocalDiskStorage,
  S3AudioStorage,
  assertStorageKey,
  audioStorageFromEnv,
  type AudioStorage,
  type S3StorageOptions,
  type StorageEnv,
} from './storage';
