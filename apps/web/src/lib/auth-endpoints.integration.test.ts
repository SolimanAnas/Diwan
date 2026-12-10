import { describe, expect, it } from 'vitest';
import { getAuth } from './auth';
import { UNUSED_EMAIL_OTP_PATHS, USED_EMAIL_OTP_PATHS } from './auth-email-limit';

/**
 * Calls the real Better Auth handler, so it proves the endpoints are really off (not just listed
 * as off). The disabled check happens before any database or mail work.
 */
function post(path: string, body: unknown) {
  const origin = process.env.APP_URL ?? 'http://localhost:3000';
  return getAuth().handler(
    new Request(`${origin}/api/auth${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify(body),
    }),
  );
}

describe('email-code endpoints', () => {
  it.each(UNUSED_EMAIL_OTP_PATHS)('%s is switched off', async (path) => {
    const response = await post(path, { email: 'reader@example.test', type: 'sign-in' });
    expect(response.status).toBe(404);
  });

  it.each(USED_EMAIL_OTP_PATHS)('%s is still served', async (path) => {
    // An empty body is refused as invalid, which shows the route exists without sending mail.
    const response = await post(path, {});
    expect(response.status).not.toBe(404);
  });
});
