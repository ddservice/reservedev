import crypto from 'node:crypto';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { SecurityPolicyError, validateWebhookUrl } from '@reserve/core';
import { requireOperator } from '@/lib/server';

const SettingsSchema = z.object({
  poll_interval_sec: z.string().regex(/^\d+$/).optional(),
  webhook_url: z.string().max(500).optional(),
  ai_provider: z.enum(['none']).optional(),
  markNotificationReadId: z.string().optional(),
  triggerBackup: z.boolean().optional(),
  testWebhook: z.boolean().optional(),
});

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireOperator(req);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = SettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid settings update' }, { status: 400 });
  }

  const now = new Date().toISOString();

  if (parsed.data.markNotificationReadId) {
    auth.db.markNotificationRead(parsed.data.markNotificationReadId, now);
    return NextResponse.json({ ok: true });
  }

  if (parsed.data.triggerBackup) {
    const backupFile = path.resolve(
      process.cwd(),
      'data',
      'backups',
      `reserve-backup-${now.replace(/[:.]/g, '-')}.db`,
    );
    auth.db.backupTo(backupFile);
    auth.db.insertAuditLog({
      id: `audit-${crypto.randomUUID()}`,
      actorId: auth.user.id,
      action: 'system.backup',
      entityType: 'database',
      entityId: path.basename(backupFile),
      detail: `Created atomic SQLite backup ${path.basename(backupFile)}`,
      createdAt: now,
    });
    return NextResponse.json({ ok: true, backupFile: path.basename(backupFile) });
  }

  if (parsed.data.testWebhook) {
    const url = (parsed.data.webhook_url ?? auth.db.getSetting('webhook_url') ?? '').trim();
    if (!url) {
      return NextResponse.json({ error: 'Set a webhook URL first' }, { status: 400 });
    }
    const result = await auth.runtime.notifier.dispatch(
      {
        id: `notif-test-${crypto.randomUUID()}`,
        kind: 'system',
        severity: 'info',
        title: 'RESERVE test notification',
        message: 'Webhook delivery is working. Restock and reservation alerts will arrive here.',
        targetUrl: null,
        readAt: null,
        createdAt: now,
      },
      url,
    );
    return NextResponse.json(
      { ok: result.ok, status: result.status, flavor: result.flavor, error: result.error },
      { status: result.ok ? 200 : 502 },
    );
  }

  if (parsed.data.webhook_url !== undefined) {
    const trimmed = parsed.data.webhook_url.trim();
    if (trimmed !== '') {
      try {
        validateWebhookUrl(trimmed);
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof SecurityPolicyError ? err.message : 'Invalid webhook URL' },
          { status: 400 },
        );
      }
    }
    auth.db.setSetting('webhook_url', trimmed, now);
  }

  if (parsed.data.poll_interval_sec !== undefined) {
    const sec = Math.max(30, Number(parsed.data.poll_interval_sec));
    auth.db.setSetting('poll_interval_sec', String(sec), now);
  }

  if (parsed.data.ai_provider !== undefined) {
    auth.db.setSetting('ai_provider', parsed.data.ai_provider, now);
  }

  auth.db.insertAuditLog({
    id: `audit-${crypto.randomUUID()}`,
    actorId: auth.user.id,
    action: 'settings.update',
    entityType: 'settings',
    entityId: 'global',
    detail: 'Updated system operational settings',
    createdAt: now,
  });

  return NextResponse.json({ ok: true, settings: auth.db.getAllSettings() });
}
