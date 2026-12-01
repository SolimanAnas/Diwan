import { schema } from '@workspace/db';
import { and, eq, isNull } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { UUID_RE } from '@/lib/http';
import { getViewer } from '@/lib/viewer';
import { getAudioStorage } from '@/lib/voice';

const { audioAssets, duelParticipants, duelTurns } = schema;

/** Who may hear a recording: its owner, and the players of the duel it was recited in. */
async function mayListen(assetId: string, ownerId: string, viewerId: string) {
  if (ownerId === viewerId) return true;
  const [row] = await getDb()
    .select({ id: duelTurns.id })
    .from(duelTurns)
    .innerJoin(
      duelParticipants,
      and(eq(duelParticipants.duelId, duelTurns.duelId), eq(duelParticipants.userId, viewerId)),
    )
    .where(eq(duelTurns.audioAssetId, assetId))
    .limit(1);
  return Boolean(row);
}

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
 * GET /api/audio/:id — stream a private recording to someone allowed to hear
 * it. Supports byte ranges (Safari needs them for <audio>). Never cached.
 */
export async function GET(request: Request, ctx: RouteContext<'/api/audio/[id]'>) {
  const viewer = await getViewer();
  if (!viewer) return new Response('Unauthorized', { status: 401 });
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
  if (!asset || !(await mayListen(id, asset.ownerId, viewer.user.id))) {
    return new Response('Not found', { status: 404 });
  }
  const bytes = await getAudioStorage().get(asset.storageKey);
  if (!bytes) return new Response('Not found', { status: 404 });

  const headers = {
    'Content-Type': asset.mimeType,
    'Cache-Control': 'private, no-store',
    'Accept-Ranges': 'bytes',
    'Content-Disposition': 'inline',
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
