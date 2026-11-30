import type { NotificationEvent } from '@reserve/contracts';
import type { ReserveDatabase } from '@reserve/db';
import { validateSafeHttpUrl } from './security.js';

export type WebhookFlavor = 'discord' | 'slack' | 'telegram' | 'ntfy' | 'generic';

export interface WebhookDispatchResult {
  ok: boolean;
  skipped?: boolean;
  status: number | null;
  flavor: WebhookFlavor | null;
  error: string | null;
  attempts: number;
}

/** LAN targets (e.g. a self-hosted ntfy) are only allowed when explicitly enabled. */
export function webhookAllowsPrivateHosts(): boolean {
  return process.env.RESERVE_WEBHOOK_ALLOW_PRIVATE === 'true';
}

export function validateWebhookUrl(rawUrl: string): string {
  return validateSafeHttpUrl(rawUrl, { allowPrivate: webhookAllowsPrivateHosts() });
}

export function detectWebhookFlavor(rawUrl: string): WebhookFlavor {
  const url = new URL(rawUrl);
  const host = url.hostname.toLowerCase();
  if (/(^|\.)discord(app)?\.com$/.test(host) && url.pathname.startsWith('/api/webhooks/')) return 'discord';
  if (host === 'hooks.slack.com') return 'slack';
  if (host === 'api.telegram.org' && /\/bot[^/]+\/sendMessage$/i.test(url.pathname)) return 'telegram';
  if (/(^|\.)ntfy\./.test(host) || host.startsWith('ntfy')) return 'ntfy';
  return 'generic';
}

function plainText(n: NotificationEvent): string {
  return [n.title, n.message, n.targetUrl].filter(Boolean).join('\n');
}

/**
 * Builds the HTTP request for a notification. Discord, Slack, Telegram (bot
 * sendMessage URL with `chat_id` query param) and ntfy get their native format;
 * anything else receives a generic JSON document.
 */
export function buildWebhookRequest(
  rawUrl: string,
  n: NotificationEvent,
): { url: string; flavor: WebhookFlavor; init: { method: 'POST'; headers: Record<string, string>; body: string } } {
  const safeUrl = validateWebhookUrl(rawUrl);
  const flavor = detectWebhookFlavor(safeUrl);
  const text = plainText(n);
  const json = (body: unknown) => ({
    method: 'POST' as const,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
  });

  switch (flavor) {
    case 'discord':
      return { url: safeUrl, flavor, init: json({ content: text.slice(0, 1900), allowed_mentions: { parse: [] } }) };
    case 'slack':
      return { url: safeUrl, flavor, init: json({ text }) };
    case 'telegram': {
      const url = new URL(safeUrl);
      const chatId = url.searchParams.get('chat_id');
      url.search = '';
      return {
        url: url.toString(),
        flavor,
        init: json({ chat_id: chatId, text, disable_web_page_preview: false }),
      };
    }
    case 'ntfy': {
      const headers: Record<string, string> = { 'Content-Type': 'text/plain; charset=utf-8' };
      if (n.targetUrl && /^[\x20-\x7e]+$/.test(n.targetUrl)) headers.Click = n.targetUrl;
      if (n.severity === 'success' || n.kind === 'restock' || n.kind === 'nature_available') {
        headers.Priority = 'high';
      }
      return { url: safeUrl, flavor, init: { method: 'POST', headers, body: text } };
    }
    default:
      return {
        url: safeUrl,
        flavor,
        init: json({
          source: 'reserve',
          id: n.id,
          kind: n.kind,
          severity: n.severity,
          title: n.title,
          message: n.message,
          url: n.targetUrl,
          createdAt: n.createdAt,
          text,
        }),
      };
  }
}

type FetchLike = (url: string, init: RequestInit) => Promise<{ ok: boolean; status: number }>;

/**
 * Sends notifications to the operator's configured webhook (`webhook_url` setting).
 * Dispatch is fire-and-forget from the event bus; `flush()` lets short-lived
 * processes (worker `--once`) wait for in-flight deliveries before exiting.
 */
export class WebhookNotifier {
  private readonly pending = new Set<Promise<WebhookDispatchResult>>();

  constructor(
    private readonly db: ReserveDatabase,
    private readonly fetchImpl: FetchLike = (url, init) => fetch(url, init),
    private readonly timeoutMs = 8000,
  ) {}

  dispatch(n: NotificationEvent, overrideUrl?: string): Promise<WebhookDispatchResult> {
    // Read the setting synchronously so a later db.close() cannot race the lookup.
    const configured = (overrideUrl ?? this.db.getSetting('webhook_url') ?? '').trim();
    if (!configured) {
      return Promise.resolve({ ok: true, skipped: true, status: null, flavor: null, error: null, attempts: 0 });
    }
    const task = this.send(configured, n).then((result) => {
      try {
        this.db.setSetting(
          'webhook_last_result',
          JSON.stringify({ at: new Date().toISOString(), notificationId: n.id, ...result }),
          new Date().toISOString(),
        );
      } catch {
        // Database may already be closed in a short-lived process.
      }
      if (!result.ok) {
        console.error(`[RESERVE] webhook delivery failed (${result.flavor}): ${result.error ?? result.status}`);
      }
      return result;
    });
    this.pending.add(task);
    void task.finally(() => this.pending.delete(task));
    return task;
  }

  async flush(): Promise<void> {
    await Promise.allSettled([...this.pending]);
  }

  private async send(rawUrl: string, n: NotificationEvent): Promise<WebhookDispatchResult> {
    let request: ReturnType<typeof buildWebhookRequest>;
    try {
      request = buildWebhookRequest(rawUrl, n);
    } catch (err) {
      return {
        ok: false,
        status: null,
        flavor: null,
        error: err instanceof Error ? err.message : 'Invalid webhook URL',
        attempts: 0,
      };
    }

    let lastError: string | null = null;
    let lastStatus: number | null = null;
    const maxAttempts = 2;
    let attemptsMade = 0;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      attemptsMade = attempt;
      try {
        const res = await this.fetchImpl(request.url, {
          ...request.init,
          redirect: 'error',
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        lastStatus = res.status;
        if (res.ok) {
          return { ok: true, status: res.status, flavor: request.flavor, error: null, attempts: attempt };
        }
        lastError = `HTTP ${res.status}`;
        // Client errors (bad token, bad chat id) will not succeed on retry, except rate limiting.
        if (res.status < 500 && res.status !== 429) break;
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Network error';
      }
      if (attempt < maxAttempts) await new Promise((r) => setTimeout(r, 1500));
    }
    return { ok: false, status: lastStatus, flavor: request.flavor, error: lastError, attempts: attemptsMade };
  }
}
