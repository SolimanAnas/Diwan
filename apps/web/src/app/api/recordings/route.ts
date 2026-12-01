import { NextResponse } from 'next/server';
import { isSameOrigin } from '@/lib/http';
import { POST_RECORDING_LIMITS, UNATTACHED_RECORDING_HOURS } from '@/lib/post-recording';
import { readRecordingUpload } from '@/lib/recording-upload';
import { recordingRateLimited, storeRecording, transcribeRecording } from '@/lib/recordings';
import { getViewer } from '@/lib/viewer';
import { activePublicSharingConsent, activeRecordingConsent } from '@/lib/voice';

function failure(message: string, status: number, code?: string) {
  return NextResponse.json({ ok: false, message, code }, { status });
}

/**
 * POST /api/recordings — a recitation for a post or a reply (multipart:
 * `audio`, `durationMs`, `purpose` = post | reply). Stored privately and
 * transcribed; it stays private and unattached until a post is published
 * with it (unattached recordings are deleted after a day). Responds with the
 * recording id, a playback URL for its owner, and the transcript, if any.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return failure('طلب من مصدر غير معروف.', 403);
  const viewer = await getViewer();
  if (!viewer?.profile) return failure('سجّل الدخول أولًا.', 401);

  const [recording, sharing] = await Promise.all([
    activeRecordingConsent(viewer.user.id),
    activePublicSharingConsent(viewer.user.id),
  ]);
  if (!recording || !sharing) {
    return failure('وافق على شروط التسجيل والنشر أولًا.', 403, 'consent_required');
  }
  if (await recordingRateLimited(viewer.user.id)) {
    return failure('محاولات كثيرة في وقت قصير. انتظر قليلًا ثم أعد المحاولة.', 429);
  }

  const upload = await readRecordingUpload(request, POST_RECORDING_LIMITS);
  if (!upload.ok) return failure(upload.message, upload.status);
  const purpose = upload.form.get('purpose') === 'reply' ? 'reply' : 'post';

  const { assetId } = await storeRecording({
    ownerId: viewer.user.id,
    purpose,
    folder: 'posts',
    consentId: recording.id,
    deleteAfter: new Date(Date.now() + UNATTACHED_RECORDING_HOURS * 3_600_000),
    input: upload.input,
  });
  const { text, isMock } = await transcribeRecording(assetId, upload.input);
  return NextResponse.json({
    ok: true,
    assetId,
    audioUrl: `/api/audio/${assetId}`,
    transcript: text,
    mockRecognizer: isMock,
  });
}
