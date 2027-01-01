import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const env: { CRON_SECRET?: string } = {};
vi.mock('./env', () => ({ serverEnv: () => env }));

const call = (authorization?: string) =>
  new Request('http://localhost/', {
    method: 'POST',
    headers: authorization ? { authorization } : {},
  });

describe('refuseCron', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.restoreAllMocks());

  it('is absent without a secret, and closed without the right one', async () => {
    const { refuseCron } = await import('./cron-auth');
    env.CRON_SECRET = undefined;
    expect(refuseCron(call('Bearer undefined'))?.status).toBe(404);
    env.CRON_SECRET = 'a'.repeat(44);
    expect(refuseCron(call())?.status).toBe(401);
    expect(refuseCron(call(`Bearer ${'b'.repeat(44)}`))?.status).toBe(401);
    expect(refuseCron(call(`Bearer ${'a'.repeat(44)}`))).toBeNull();
  });

  it('warns once about a short secret, without printing it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { refuseCron } = await import('./cron-auth');
    env.CRON_SECRET = 'short-one';
    refuseCron(call());
    expect(refuseCron(call('Bearer short-one'))).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls.join()).not.toContain('short-one');
  });
});
