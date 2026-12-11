import { NextResponse, type NextRequest } from 'next/server';
import { REFERRAL_CODE_RE, REFERRAL_COOKIE, REFERRAL_COOKIE_DAYS } from '@/lib/referrals';

/**
 * A friend's invite link: remember the code for a while (a reader may browse before they
 * sign up), then take them to the front door.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
): Promise<NextResponse> {
  const { code } = await params;
  const response = NextResponse.redirect(new URL('/', request.url));
  if (REFERRAL_CODE_RE.test(code)) {
    response.cookies.set(REFERRAL_COOKIE, code, {
      httpOnly: true,
      sameSite: 'lax',
      secure: request.nextUrl.protocol === 'https:',
      path: '/',
      maxAge: REFERRAL_COOKIE_DAYS * 86_400,
    });
  }
  return response;
}
