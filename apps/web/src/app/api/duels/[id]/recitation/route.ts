import { baseMimeType, sniffAudioType } from '@workspace/recognition';
import { NextResponse } from 'next/server';
import { DUEL_ERROR_MESSAGES, DuelError, submitRecording } from '@/lib/duels/service';
import { MAX_RECORDING_BYTES, MAX_RECORDING_SECONDS } from '@/lib/duels/shared';
import { getDuelView } from '@/lib/duels/view';
import { UUID_RE, isSameOrigin } from '@/lib/http';
import { getViewer } from '@/lib/viewer';

/** Containers MediaRecorder produces in current browsers. */
const RECORDED_TYPES = new Set(['audio/webm', 'audio/ogg', 'audio/mp4']);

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

  const declaredLength = Number(request.headers.get('content-length') ?? 0);
  if (declaredLength > MAX_RECORDING_BYTES + 64_000) {
    return failure('التسجيل أطول من المسموح.', 413);
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return failure('تعذّرت قراءة التسجيل.', 400);
  }
  const audio = form.get('audio');
  const turn = Number(form.get('turn'));
  const durationMs = Number(form.get('durationMs'));
  if (!(audio instanceof Blob) || !Number.isInteger(turn) || turn < 1) {
    return failure('تعذّرت قراءة التسجيل.', 400);
  }
  if (audio.size === 0 || audio.size > MAX_RECORDING_BYTES) {
    return failure('التسجيل فارغ أو أطول من المسموح.', 413);
  }
  if (Number.isFinite(durationMs) && durationMs > (MAX_RECORDING_SECONDS + 2) * 1000) {
    return failure('التسجيل أطول من المسموح.', 413);
  }

  const bytes = new Uint8Array(await audio.arrayBuffer());
  const sniffed = sniffAudioType(bytes);
  const declared = audio.type ? baseMimeType(audio.type) : sniffed;
  if (!sniffed || !RECORDED_TYPES.has(sniffed) || declared !== sniffed) {
    return failure('صيغة التسجيل غير مدعومة.', 415);
  }

  try {
    await submitRecording(viewer.user.id, id, turn, {
      bytes,
      mimeType: sniffed,
      durationMs: Number.isFinite(durationMs) && durationMs > 0 ? Math.round(durationMs) : null,
    });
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
