import { getReserveRuntime } from '@/lib/server';

export const dynamic = 'force-dynamic';

const OUTBOX_POLL_MS = 1500;

/**
 * Server-Sent Events stream backed by the SQLite `domain_events` outbox, so events
 * produced by the separate worker process reach the browser as well as events
 * produced inside the web process.
 */
export async function GET(req: Request): Promise<Response> {
  const { db } = await getReserveRuntime();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };
      const send = (event: { type: string; payload: unknown; emittedAt?: string }) =>
        write(`data: ${JSON.stringify(event)}\n\n`);

      send({ type: 'connected', payload: { at: new Date().toISOString() } });

      let lastId = db.latestDomainEventId();
      const poll = setInterval(() => {
        if (closed) return;
        try {
          for (const evt of db.listDomainEventsAfter(lastId, 200)) {
            lastId = evt.id;
            send({ type: evt.type, payload: evt.payload, emittedAt: evt.emittedAt });
          }
        } catch (err) {
          console.error('[RESERVE] SSE outbox poll failed:', err);
        }
      }, OUTBOX_POLL_MS);

      const keepAlive = setInterval(() => write(': heartbeat\n\n'), 20000);

      req.signal.addEventListener('abort', () => {
        closed = true;
        clearInterval(poll);
        clearInterval(keepAlive);
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
