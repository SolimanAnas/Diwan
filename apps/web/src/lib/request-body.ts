import 'server-only';

export type BodyResult<T> = { ok: true; value: T } | { ok: false; status: 400 | 413 };

/**
 * Read at most `maxBytes` of a request's body. The `content-length` header is optional and set by
 * the caller, so the bytes themselves are counted and reading stops as soon as there are too many.
 */
async function readBody(
  request: Request,
  maxBytes: number,
): Promise<BodyResult<Uint8Array<ArrayBuffer>>> {
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) {
    return { ok: false, status: 413 };
  }
  const reader = request.body?.getReader();
  if (!reader) return { ok: false, status: 400 };
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        void reader.cancel().catch(() => undefined);
        return { ok: false, status: 413 };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400 };
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, value: bytes };
}

/** A multipart form of at most `maxBytes`, counting its headers and separators. */
export async function readForm(request: Request, maxBytes: number): Promise<BodyResult<FormData>> {
  const body = await readBody(request, maxBytes);
  if (!body.ok) return body;
  const type = request.headers.get('content-type') ?? '';
  try {
    const form = await new Response(body.value, { headers: { 'content-type': type } }).formData();
    return { ok: true, value: form };
  } catch {
    return { ok: false, status: 400 };
  }
}

/** A JSON body of at most `maxBytes`. */
export async function readJson(request: Request, maxBytes = 64_000): Promise<BodyResult<unknown>> {
  const body = await readBody(request, maxBytes);
  if (!body.ok) return body;
  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(body.value)) };
  } catch {
    return { ok: false, status: 400 };
  }
}
