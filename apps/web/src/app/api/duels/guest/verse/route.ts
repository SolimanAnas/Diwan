import { NextResponse } from 'next/server';
import { checkableText, guestCallAllowed, guestCheck } from '@/lib/duels/guest-library';
import { GUEST_RATE_LIMITED } from '@/lib/duels/guest-shared';
import { isSameOrigin } from '@/lib/http';

function failure(message: string, status: number) {
  return NextResponse.json({ ok: false, message }, { status });
}

/**
 * POST /api/duels/guest/verse — `{ text }`. Identifies a verse typed in a signed-out duel against
 * the whole library. Nothing is stored; the duel itself runs in the browser.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return failure('طلب من مصدر غير معروف.', 403);
  const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
  if (!checkableText(body?.text)) return failure('اكتب بيتًا بالعربية.', 400);
  if (!(await guestCallAllowed('check', request.headers))) return failure(GUEST_RATE_LIMITED, 429);
  return NextResponse.json({ ok: true, check: await guestCheck(body.text) });
}
