import { NextResponse } from 'next/server';
import {
  fromOurPages,
  guestBotReply,
  guestCallAllowed,
  parseBotLevel,
  parseUsedKeys,
} from '@/lib/duels/guest-library';
import { GUEST_RATE_LIMITED } from '@/lib/duels/guest-shared';
import { readJson } from '@/lib/request-body';

function failure(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

/**
 * POST /api/duels/guest/bot — `{ requiredLetter, usedKeys, level }`. The bot's verse for a
 * signed-out duel, chosen from the whole verified library as in a signed-in duel.
 */
export async function POST(request: Request) {
  if (!fromOurPages(request)) return failure('طلب من مصدر غير معروف.', 403);
  const json = await readJson(request, 1_000_000);
  const body = (json.ok ? json.value : null) as Record<string, unknown> | null;
  const level = parseBotLevel(body?.level);
  const usedKeys = parseUsedKeys(body?.usedKeys);
  const letter = body?.requiredLetter;
  const requiredLetter =
    typeof letter === 'string' && [...letter].length === 1 ? letter : letter === null ? null : '';
  if (!level || !usedKeys || requiredLetter === '') return failure('طلب غير صالح.', 400);
  if (!(await guestCallAllowed('bot', request.headers))) return failure(GUEST_RATE_LIMITED, 429);
  return NextResponse.json({
    ok: true,
    reply: await guestBotReply(requiredLetter, usedKeys, level),
  });
}
