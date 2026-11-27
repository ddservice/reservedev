import { reserveEventBus, type ReserveDomainEvent } from '@reserve/core';
import { getReserveRuntime } from '@/lib/server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  await getReserveRuntime();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: ReserveDomainEvent | { type: string; payload: unknown }) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          // Stream closed
        }
      };

      send({ type: 'connected', payload: { at: new Date().toISOString() } });

      const onEvent = (evt: ReserveDomainEvent) => send(evt);
      reserveEventBus.on('domain_event', onEvent);

      const keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': heartbeat\n\n'));
        } catch {
          clearInterval(keepAlive);
        }
      }, 20000);

      req.signal.addEventListener('abort', () => {
        clearInterval(keepAlive);
        reserveEventBus.off('domain_event', onEvent);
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
