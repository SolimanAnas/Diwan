import { NextResponse } from 'next/server';
import {
  fromOurPages,
  guestCallAllowed,
  guestSpeechOnDevice,
  guestTranscribe,
} from '@/lib/duels/guest-library';
import {
  GUEST_RATE_LIMITED,
  GUEST_RECORDING_CONSENT_HEADER,
  GUEST_RECORDING_CONSENT_REQUIRED,
  GUEST_RECORDING_CONSENT_VERSION,
} from '@/lib/duels/guest-shared';
import { MAX_RECORDING_BYTES, MAX_RECORDING_SECONDS } from '@/lib/duels/shared';
import { readRecordingUpload } from '@/lib/recording-upload';

function failure(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

/**
 * POST /api/duels/guest/recitation — multipart `audio` and `durationMs`. With a real speech
 * provider, turns a signed-out player's recording into text and identifies the verse. The audio
 * is forwarded only after the request confirms the current guest notice. Diwan does not save
 * guest clips. When browser dictation is used, this endpoint is not needed.
 */
export async function POST(request: Request) {
  if (!fromOurPages(request)) return failure('طلب من مصدر غير معروف.', 403);
  if (request.headers.get(GUEST_RECORDING_CONSENT_HEADER) !== GUEST_RECORDING_CONSENT_VERSION) {
    return failure(GUEST_RECORDING_CONSENT_REQUIRED, 403);
  }
  if (guestSpeechOnDevice()) return failure('اكتب نص البيت الذي أنشدته.', 409);
  if (!(await guestCallAllowed('transcribe', request.headers))) {
    return failure(GUEST_RATE_LIMITED, 429);
  }
  const upload = await readRecordingUpload(request, {
    maxBytes: MAX_RECORDING_BYTES,
    maxSeconds: MAX_RECORDING_SECONDS,
  });
  if (!upload.ok) return failure(upload.message, upload.status);
  return NextResponse.json({ ok: true, ...(await guestTranscribe(upload.input)) });
}
