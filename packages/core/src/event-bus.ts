import { EventEmitter } from 'node:events';
import type { NotificationEvent } from '@reserve/contracts';

export interface ReserveDomainEvent {
  type: 'notification' | 'stock_updated' | 'nature_updated' | 'cart_updated' | 'job_updated';
  payload: unknown;
  emittedAt: string;
}

class ReserveEventBus extends EventEmitter {
  publish(event: ReserveDomainEvent): void {
    this.emit('domain_event', event);
  }

  publishNotification(n: NotificationEvent): void {
    this.publish({
      type: 'notification',
      payload: n,
      emittedAt: new Date().toISOString(),
    });
  }
}

export const reserveEventBus = new ReserveEventBus();
