import { NextResponse } from 'next/server';
import { DUEL_ERROR_MESSAGES, DuelError, submitRecording } from '@/lib/duels/service';
import { MAX_RECORDING_BYTES, MAX_RECORDING_SECONDS } from '@/lib/duels/shared';
import { getDuelView } from '@/lib/duels/view';
import { UUID_RE, isSameOrigin } from '@/lib/http';
import { readRecordingUpload } from '@/lib/recording-upload';
import { getViewer } from '@/lib/viewer';

const STATUS: Partial<Record<DuelError['code'], number>> = {
  not_found: 404,
  consent_required: 403,
  rate_limited: 429,
};

function failure(message: string, status: number, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, message, ...extra }, { status });
}

/**
 * POST /api/duels/:id/recitation — multipart form: `audio` (the recording),
 * `turn` (the turn it answers) and `durationMs`. Responds with the duel view.
 */
export async function POST(request: Request, ctx: RouteContext<'/api/duels/[id]/recitation'>) {
  if (!isSameOrigin(request)) return failure('طلب من مصدر غير معروف.', 403);
  const viewer = await getViewer();
  if (!viewer?.profile) return failure('سجّل الدخول أولًا.', 401);
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return failure(DUEL_ERROR_MESSAGES.not_found, 404);

  const upload = await readRecordingUpload(request, {
    maxBytes: MAX_RECORDING_BYTES,
    maxSeconds: MAX_RECORDING_SECONDS,
  });
  if (!upload.ok) return failure(upload.message, upload.status);
  const turn = Number(upload.form.get('turn'));
  if (!Number.isInteger(turn) || turn < 1) return failure('تعذّرت قراءة التسجيل.', 400);

  try {
    await submitRecording(viewer.user.id, id, turn, upload.input);
  } catch (error) {
    if (!(error instanceof DuelError)) throw error;
    const view = await getDuelView(id, viewer.user.id);
    return failure(DUEL_ERROR_MESSAGES[error.code], STATUS[error.code] ?? 409, {
      code: error.code,
      view,
    });
  }
  return NextResponse.json({ ok: true, view: await getDuelView(id, viewer.user.id) });
}
