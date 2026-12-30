import { describe, expect, it } from 'vitest';
import { readForm, readJson } from './request-body';

/** A request that never says how long it is, counting the bytes it was asked for. */
function endless(contentType: string) {
  const seen = { bytes: 0, cancelled: false };
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      seen.bytes += 16_384;
      if (seen.bytes > 50_000_000) controller.close();
      else controller.enqueue(new Uint8Array(16_384));
    },
    cancel() {
      seen.cancelled = true;
    },
  });
  const init = { method: 'POST', body, duplex: 'half', headers: { 'content-type': contentType } };
  return { seen, request: new Request('http://localhost/', init as RequestInit) };
}

describe('request bodies', () => {
  it.each([
    ['form', readForm, 'multipart/form-data; boundary=x'],
    ['JSON', readJson, 'application/json'],
  ] as const)('stops reading an oversized %s that declares no length', async (_, read, type) => {
    const { seen, request } = endless(type);
    expect(request.headers.has('content-length')).toBe(false);
    expect(await read(request, 100_000)).toEqual({ ok: false, status: 413 });
    expect(seen.cancelled).toBe(true);
    expect(seen.bytes).toBeLessThan(200_000);
  });

  it('reads ordinary bodies', async () => {
    const form = new FormData();
    form.set('turn', '٣');
    form.set('audio', new Blob([new Uint8Array([1, 2, 3])]), 'a');
    const read = await readForm(
      new Request('http://localhost/', { method: 'POST', body: form }),
      1e4,
    );
    if (!read.ok) throw new Error('unread');
    expect(read.value.get('turn')).toBe('٣');
    expect((read.value.get('audio') as Blob).size).toBe(3);

    const json = (body: string) => new Request('http://localhost/', { method: 'POST', body });
    expect(await readJson(json('{"a":"بيت"}'))).toEqual({ ok: true, value: { a: 'بيت' } });
    expect(await readJson(json('{'))).toEqual({ ok: false, status: 400 });
  });
});
