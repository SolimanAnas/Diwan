import { schema } from '@workspace/db';
import { GRACE_MS } from '@workspace/duel-engine';
import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import { tickDuel } from '@/lib/duels/service';
import { getDuelView } from '@/lib/duels/view';
import { UUID_RE } from '@/lib/http';
import { getViewer } from '@/lib/viewer';

const { duels } = schema;

/** Close each stream after a while; EventSource reconnects on its own. */
const STREAM_LIFETIME_MS = 5 * 60_000;
const ACTIVE_POLL_MS = 1_000;
const LOBBY_POLL_MS = 4_000;
const KEEP_ALIVE_MS = 15_000;
/**
 * Open streams one person may hold at once (a few tabs or devices). Each one
 * queries the database frequently, so without a cap one account could open
 * hundreds. Counted per server process.
 */
const MAX_STREAMS_PER_USER = 4;
const openStreams = new Map<string, number>();

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

/**
 * GET /api/duels/:id/stream — Server-Sent Events. Sends a `snapshot` event
 * (the viewer's duel view) on connect and whenever the duel changes. Postgres
 * is the source of truth: the stream polls the duel's event counter every
 * second during play (less often in the lobby) and resolves expired timers,
 * so it works across server instances without a message broker.
 */
export async function GET(request: Request, ctx: RouteContext<'/api/duels/[id]/stream'>) {
  const viewer = await getViewer();
  if (!viewer) return new Response('Unauthorized', { status: 401 });
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return new Response('Not found', { status: 404 });
  const first = await getDuelView(id, viewer.user.id);
  if (!first) return new Response('Not found', { status: 404 });
  const userId = viewer.user.id;
  const held = openStreams.get(userId) ?? 0;
  if (held >= MAX_STREAMS_PER_USER) return new Response('Too many streams', { status: 429 });
  openStreams.set(userId, held + 1);

  const signal = request.signal;
  const encoder = new TextEncoder();
  const db = getDb();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        const remaining = (openStreams.get(userId) ?? 1) - 1;
        if (remaining > 0) openStreams.set(userId, remaining);
        else openStreams.delete(userId);
        try {
          controller.close();
        } catch {
          // Already closed by the client.
        }
      };
      signal.addEventListener('abort', close, { once: true });
      const send = (chunk: string) => {
        if (!closed) controller.enqueue(encoder.encode(chunk));
      };

      send('retry: 2000\n\n');
      const openedAt = Date.now();
      let lastBeat = Date.now();
      let view = first;
      let sentSeq = -1;
      let sentStatus = '';
      try {
        while (!closed && Date.now() - openedAt < STREAM_LIFETIME_MS) {
          if (view.seq !== sentSeq || view.status !== sentStatus) {
            send(`event: snapshot\ndata: ${JSON.stringify(view)}\n\n`);
            sentSeq = view.seq;
            sentStatus = view.status;
            lastBeat = Date.now();
            if (view.status !== 'active' && view.status !== 'lobby') break;
          } else if (Date.now() - lastBeat >= KEEP_ALIVE_MS) {
            send(': keep-alive\n\n');
            lastBeat = Date.now();
          }

          await sleep(view.status === 'lobby' ? LOBBY_POLL_MS : ACTIVE_POLL_MS, signal);
          if (closed) break;
          const [row] = await db
            .select({ seq: duels.lastEventSeq, status: duels.status, deadlineAt: duels.deadlineAt })
            .from(duels)
            .where(eq(duels.id, id))
            .limit(1);
          if (!row) break;
          let changed = row.seq !== sentSeq || row.status !== sentStatus;
          if (
            row.status === 'active' &&
            row.deadlineAt &&
            Date.now() >= row.deadlineAt.getTime() + GRACE_MS
          ) {
            await tickDuel(id);
            changed = true;
          }
          if (changed) {
            const next = await getDuelView(id, userId);
            if (!next) break;
            view = next;
          }
        }
      } catch (error) {
        console.error('Duel stream failed', error);
      } finally {
        close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
