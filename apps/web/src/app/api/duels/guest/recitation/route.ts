import { NextResponse } from 'next/server';
import { guestCallAllowed, guestSpeechOnDevice, guestTranscribe } from '@/lib/duels/guest-library';
import { GUEST_RATE_LIMITED } from '@/lib/duels/guest-shared';
import { MAX_RECORDING_BYTES, MAX_RECORDING_SECONDS } from '@/lib/duels/shared';
import { isSameOrigin } from '@/lib/http';
import { readRecordingUpload } from '@/lib/recording-upload';

function failure(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

/**
 * POST /api/duels/guest/recitation — multipart `audio` and `durationMs`. With a real speech
 * provider, turns a signed-out player's recording into text and identifies the verse. The audio
 * goes to the provider only; it is never stored. With the on-device stand-in there is nothing to
 * do here (the browser turns speech into text itself).
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return failure('طلب من مصدر غير معروف.', 403);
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
