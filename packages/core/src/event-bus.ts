import { EventEmitter } from 'node:events';
import type { NotificationEvent } from '@reserve/contracts';

export interface ReserveDomainEvent {
  type: 'notification' | 'stock_updated' | 'nature_updated' | 'cart_updated' | 'job_updated';
  payload: unknown;
  emittedAt: string;
}

/** Durable sink shared by every process that opens the same SQLite file. */
export interface DomainEventOutbox {
  insertDomainEvent(event: ReserveDomainEvent): number;
}

export type NotificationSink = (notification: NotificationEvent) => Promise<unknown> | unknown;

/**
 * In-process event bus. When an outbox is attached, every event is also persisted
 * so other processes (e.g. web SSE while the worker runs the checks) can read it.
 */
class ReserveEventBus extends EventEmitter {
  private outbox: DomainEventOutbox | null = null;
  private notificationSink: NotificationSink | null = null;

  attachOutbox(outbox: DomainEventOutbox | null): void {
    this.outbox = outbox;
  }

  setNotificationSink(sink: NotificationSink | null): void {
    this.notificationSink = sink;
  }

  publish(event: ReserveDomainEvent): void {
    if (this.outbox) {
      try {
        this.outbox.insertDomainEvent(event);
      } catch (err) {
        console.error('[RESERVE] failed to persist domain event:', err);
      }
    }
    this.emit('domain_event', event);
  }

  publishNotification(n: NotificationEvent): void {
    this.publish({
      type: 'notification',
      payload: n,
      emittedAt: new Date().toISOString(),
    });
    if (this.notificationSink) {
      try {
        void Promise.resolve(this.notificationSink(n)).catch((err: unknown) =>
          console.error('[RESERVE] notification sink failed:', err),
        );
      } catch (err) {
        console.error('[RESERVE] notification sink failed:', err);
      }
    }
  }
}

export const reserveEventBus = new ReserveEventBus();
