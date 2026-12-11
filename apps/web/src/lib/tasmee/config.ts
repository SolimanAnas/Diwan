/**
 * Where the on-device Arabic recogniser's model lives. The file is about 131 MB (uint8 ONNX of
 * NVIDIA's FastConformer Arabic CTC, CC-BY-4.0), so it is downloaded only when the reader opts in
 * and is cached by the browser afterwards.
 */
export const TASMEE_MODEL_URLS: string[] = [
  process.env.NEXT_PUBLIC_TASMEE_MODEL_URL ??
    'https://pub-cc0cb21aa3184d36978638448759d480.r2.dev/fastconformer_ar_ctc_q8.onnx',
].filter(Boolean);

export const TASMEE_MODEL_MB = 131;
/** The Cache Storage bucket the worker keeps the model in (must match tasmee-worker.js). */
export const TASMEE_MODEL_CACHE = 'diwan-tasmee-model-v1';
export const TASMEE_WORKER_URL = '/asr/tasmee-worker.js';
export const TASMEE_VOCAB_URL = '/asr/vocab.json';
