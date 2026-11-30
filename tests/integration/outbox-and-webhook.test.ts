import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { NotificationEvent } from '@reserve/contracts';
import { ReserveDatabase } from '../../packages/db/src/index.js';
import {
  buildWebhookRequest,
  detectWebhookFlavor,
  reserveEventBus,
  WebhookNotifier,
} from '../../packages/core/src/index.js';

const sample: NotificationEvent = {
  id: 'notif-1',
  kind: 'restock',
  severity: 'success',
  title: 'Restock detected: PS5 Pro',
  message: 'Sony Store out_of_stock -> in_stock (฿29,490).',
  targetUrl: 'https://store.sony.co.th/products/ps5-pro',
  readAt: null,
  createdAt: '2026-11-29T00:00:00.000Z',
};

describe('Cross-process event outbox', () => {
  it('lets a second connection (web SSE) read events written by another (worker)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reserve-outbox-'));
    const dbPath = path.join(dir, 'reserve.db');
    const worker = new ReserveDatabase(dbPath);
    const web = new ReserveDatabase(dbPath);
    try {
      const cursor = web.latestDomainEventId();
      reserveEventBus.attachOutbox(worker);
      reserveEventBus.publish({ type: 'stock_updated', payload: { listingId: 'l1' }, emittedAt: new Date().toISOString() });
      reserveEventBus.publishNotification(sample);
      reserveEventBus.attachOutbox(null);

      const events = web.listDomainEventsAfter(cursor);
      expect(events.map((e) => e.type)).toEqual(['stock_updated', 'notification']);
      expect((events[1]?.payload as NotificationEvent).title).toBe(sample.title);
      expect(web.listDomainEventsAfter(events[1]!.id)).toHaveLength(0);
    } finally {
      worker.close();
      web.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('Webhook notifications', () => {
  it('formats Discord, Slack, Telegram, ntfy and generic payloads', () => {
    expect(detectWebhookFlavor('https://discord.com/api/webhooks/1/abc')).toBe('discord');
    expect(detectWebhookFlavor('https://hooks.slack.com/services/T/B/X')).toBe('slack');
    expect(detectWebhookFlavor('https://ntfy.sh/my-topic')).toBe('ntfy');

    const tg = buildWebhookRequest('https://api.telegram.org/bot123:ABC/sendMessage?chat_id=42', sample);
    expect(tg.flavor).toBe('telegram');
    expect(tg.url).toBe('https://api.telegram.org/bot123:ABC/sendMessage');
    expect(JSON.parse(tg.init.body)).toMatchObject({ chat_id: '42' });

    const ntfy = buildWebhookRequest('https://ntfy.sh/my-topic', sample);
    expect(ntfy.init.body).toContain('Restock detected');
    expect(ntfy.init.headers.Priority).toBe('high');

    const generic = buildWebhookRequest('https://example.com/hook', sample);
    expect(JSON.parse(generic.init.body)).toMatchObject({ kind: 'restock', url: sample.targetUrl });
  });

  it('refuses private-network webhook targets by default', () => {
    expect(() => buildWebhookRequest('http://192.168.1.10/hook', sample)).toThrow();
  });

  it('delivers to the configured URL, retries server errors, and records the result', async () => {
    const db = new ReserveDatabase(':memory:');
    db.setSetting('webhook_url', 'https://example.com/hook', new Date().toISOString());
    const calls: string[] = [];
    let attempt = 0;
    const notifier = new WebhookNotifier(db, async (url) => {
      calls.push(url);
      attempt += 1;
      return { ok: attempt > 1, status: attempt > 1 ? 204 : 503 };
    });
    const result = await notifier.dispatch(sample);
    expect(result).toMatchObject({ ok: true, status: 204, attempts: 2 });
    expect(calls).toEqual(['https://example.com/hook', 'https://example.com/hook']);
    expect(JSON.parse(db.getSetting('webhook_last_result') ?? '{}')).toMatchObject({ ok: true });

    db.setSetting('webhook_url', '', new Date().toISOString());
    expect((await notifier.dispatch(sample)).skipped).toBe(true);
    db.close();
  });
});
