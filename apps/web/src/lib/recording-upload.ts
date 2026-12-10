import 'server-only';
import { baseMimeType, sniffAudioType } from '@workspace/recognition';
import type { RecordingInput } from './recordings';

/** Containers MediaRecorder produces in current browsers. */
const RECORDED_TYPES = new Set(['audio/webm', 'audio/ogg', 'audio/mp4']);

export type UploadResult =
  | { ok: true; input: RecordingInput; form: FormData }
  | { ok: false; status: number; message: string };

/**
 * Read and check a multipart recording upload (`audio`, `durationMs`): size
 * and duration limits, and the container sniffed from the bytes, which must
 * agree with what the browser declared.
 */
export async function readRecordingUpload(
  request: Request,
  limits: { maxBytes: number; maxSeconds: number },
): Promise<UploadResult> {
  const fail = (status: number, message: string): UploadResult => ({ ok: false, status, message });
  const declaredLength = Number(request.headers.get('content-length') ?? 0);
  if (declaredLength > limits.maxBytes + 64_000) return fail(413, 'التسجيل أطول من المسموح.');
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(400, 'تعذّرت قراءة التسجيل.');
  }
  const audio = form.get('audio');
  const durationMs = Number(form.get('durationMs'));
  if (!(audio instanceof Blob)) return fail(400, 'تعذّرت قراءة التسجيل.');
  if (audio.size === 0 || audio.size > limits.maxBytes) {
    return fail(413, 'التسجيل فارغ أو أطول من المسموح.');
  }
  // The recorder always sends the length; without it the length check could be skipped.
  if (!Number.isFinite(durationMs) || durationMs <= 0) return fail(400, 'تعذّرت قراءة التسجيل.');
  if (durationMs > (limits.maxSeconds + 2) * 1000) {
    return fail(413, 'التسجيل أطول من المسموح.');
  }
  const bytes = new Uint8Array(await audio.arrayBuffer());
  const sniffed = sniffAudioType(bytes);
  const declared = audio.type ? baseMimeType(audio.type) : sniffed;
  if (!sniffed || !RECORDED_TYPES.has(sniffed) || declared !== sniffed) {
    return fail(415, 'صيغة التسجيل غير مدعومة.');
  }
  return {
    ok: true,
    form,
    input: {
      bytes,
      mimeType: sniffed,
      durationMs: Math.round(durationMs),
    },
  };
}
