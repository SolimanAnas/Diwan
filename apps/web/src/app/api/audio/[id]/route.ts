import { schema } from '@workspace/db';
import { and, eq, isNull } from 'drizzle-orm';
import { mayListen } from '@/lib/audio-access';
import { getDb } from '@/lib/db';
import { UUID_RE } from '@/lib/http';
import { getViewer } from '@/lib/viewer';
import { getAudioStorage } from '@/lib/voice';

const { audioAssets } = schema;

/** Parse a single `bytes=start-end` range. */
function parseRange(header: string | null, size: number): [number, number] | null {
  const match = header ? /^bytes=(\d*)-(\d*)$/u.exec(header.trim()) : null;
  if (!match || (match[1] === '' && match[2] === '')) return null;
  let start: number;
  let end: number;
  if (match[1] === '') {
    start = Math.max(0, size - Number(match[2]));
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  return start <= end && start < size ? [start, end] : null;
}

/**
 * GET /api/audio/:id — stream a recording to someone allowed to hear it (see
 * `mayListen`; signed-out visitors can hear published posts and public
 * recaps). Anything else is a plain 404, so private recordings are not
 * revealed. Supports byte ranges (Safari needs them for <audio>). Never
 * cached, so revoking access takes effect at once.
 */
export async function GET(request: Request, ctx: RouteContext<'/api/audio/[id]'>) {
  const viewer = await getViewer();
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return new Response('Not found', { status: 404 });

  const [asset] = await getDb()
    .select({
      ownerId: audioAssets.ownerId,
      storageKey: audioAssets.storageKey,
      mimeType: audioAssets.mimeType,
    })
    .from(audioAssets)
    .where(and(eq(audioAssets.id, id), isNull(audioAssets.deletedAt)))
    .limit(1);
  if (!asset || !(await mayListen({ id, ownerId: asset.ownerId }, viewer))) {
    return new Response('Not found', { status: 404 });
  }
  const bytes = await getAudioStorage().get(asset.storageKey);
  if (!bytes) return new Response('Not found', { status: 404 });

  const headers = {
    'Content-Type': asset.mimeType,
    'Cache-Control': 'private, no-store',
    'Accept-Ranges': 'bytes',
    'Content-Disposition': 'inline',
    'X-Content-Type-Options': 'nosniff',
  };
  const range = parseRange(request.headers.get('range'), bytes.byteLength);
  if (request.headers.get('range') && !range) {
    return new Response(null, {
      status: 416,
      headers: { ...headers, 'Content-Range': `bytes */${bytes.byteLength}` },
    });
  }
  if (range) {
    const [start, end] = range;
    return new Response(bytes.slice(start, end + 1), {
      status: 206,
      headers: {
        ...headers,
        'Content-Range': `bytes ${start}-${end}/${bytes.byteLength}`,
        'Content-Length': String(end - start + 1),
      },
    });
  }
  return new Response(bytes, {
    headers: { ...headers, 'Content-Length': String(bytes.byteLength) },
  });
}
