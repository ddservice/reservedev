import crypto from 'node:crypto';
import type {
  AdapterExecutionContext,
  CartAssistAdapter,
  MonitoredListing,
  MonitorJob,
  NatureReservationAdapter,
  NatureReservationPlan,
  NatureReservationTarget,
  NotificationEvent,
  ProductDiscoveryAdapter,
  Retailer,
  RetailerMonitorAdapter,
} from '@reserve/contracts';
import type { ReserveDatabase } from '@reserve/db';
import { AuthService } from './auth.js';
import { AssistedCartOrchestrator } from './cart-orchestrator.js';
import { reserveEventBus } from './event-bus.js';
import { StockMonitorService } from './monitor-engine.js';
import { WebhookNotifier } from './notifier.js';
import { NatureReservationService } from './nature-engine.js';

export interface ReserveRuntimeDeps {
  db: ReserveDatabase;
  discoveryAdapter: ProductDiscoveryAdapter;
  monitorAdapters: RetailerMonitorAdapter[];
  cartAdapters: CartAssistAdapter[];
  natureAdapter: NatureReservationAdapter;
  defaultNatureTarget: NatureReservationTarget;
}

function stableId(prefix: string, seed: string): string {
  const hash = crypto.createHash('sha1').update(seed).digest('hex').slice(0, 12);
  return `${prefix}-${hash}`;
}

export class ReserveRuntime {
  public readonly auth: AuthService;
  public readonly stockMonitor: StockMonitorService;
  public readonly cartOrchestrator: AssistedCartOrchestrator;
  public readonly natureService: NatureReservationService;
  public readonly notifier: WebhookNotifier;
  private bootstrapped = false;

  constructor(private readonly deps: ReserveRuntimeDeps) {
    this.auth = new AuthService(deps.db);
    this.stockMonitor = new StockMonitorService(deps.db, deps.monitorAdapters);
    this.cartOrchestrator = new AssistedCartOrchestrator(deps.db, deps.cartAdapters);
    this.natureService = new NatureReservationService(deps.db, [deps.natureAdapter]);
    this.notifier = new WebhookNotifier(deps.db);
    // Persist events so other processes sharing this SQLite file (web SSE <-> worker) see them,
    // and push notifications to the operator's webhook from whichever process created them.
    reserveEventBus.attachOutbox(deps.db);
    reserveEventBus.setNotificationSink((n) => this.notifier.dispatch(n));
  }

  /**
   * Months the nature poll should cover: the current Thai month plus every month
   * that holds a preferred/alternative date of an active plan, clipped to the season.
   */
  getNatureMonthsToPoll(nowMs = Date.now()): string[] {
    const target =
      this.deps.db.listNatureTargets().find((t) => t.id === this.deps.defaultNatureTarget.id) ??
      this.deps.defaultNatureTarget;
    const today = new Date(nowMs + 7 * 3600 * 1000).toISOString().slice(0, 10);
    const months = new Set<string>([today.slice(0, 7)]);
    for (const plan of this.deps.db.listNaturePlans()) {
      if (plan.targetId !== target.id || plan.status === 'cancelled') continue;
      for (const d of [plan.preferredDate, ...plan.alternativeDates]) {
        if (d >= today) months.add(d.slice(0, 7));
      }
    }
    const seasonStartMonth = target.seasonStart.slice(0, 7);
    const seasonEndMonth = target.seasonEnd.slice(0, 7);
    const inSeason = [...months].filter((m) => m >= seasonStartMonth && m <= seasonEndMonth).sort();
    return inSeason.length > 0 ? inSeason : [today.slice(0, 7)];
  }

  /** Waits for in-flight webhook deliveries (used before a short-lived process exits). */
  async flushNotifications(): Promise<void> {
    await this.notifier.flush();
  }

  async bootstrap(allowLiveNetwork = false): Promise<void> {
    if (this.bootstrapped) return;
    this.auth.ensureDefaultAdmin();

    const now = new Date().toISOString();
    if (!this.deps.db.getSetting('ai_provider')) {
      this.deps.db.setSetting('ai_provider', 'none', now);
      this.deps.db.setSetting('poll_interval_sec', '120', now);
      this.deps.db.setSetting('discovery_interval_sec', '21600', now);
      this.deps.db.setSetting('webhook_url', '', now);
      this.deps.db.setSetting('theme_default', 'system', now);
    }

    const existingJobs = this.deps.db.listMonitorJobs();
    if (existingJobs.length === 0) {
      const jobs: MonitorJob[] = [
        {
          id: 'job-stock-poll',
          name: 'PS5 Thailand Stock & Price Poll',
          kind: 'stock_poll',
          intervalSec: 120,
          enabled: true,
          lastRunAt: null,
          nextRunAt: now,
          lastStatus: 'idle',
          lastDurationMs: null,
          lastSummary: 'Waiting for first scheduled check',
        },
        {
          id: 'job-retailer-discovery',
          name: 'Official Thailand Retailer Discovery',
          kind: 'retailer_discovery',
          intervalSec: 21600,
          enabled: true,
          lastRunAt: null,
          nextRunAt: now,
          lastStatus: 'idle',
          lastDurationMs: null,
          lastSummary: 'Discovers official PlayStation Thailand retailers periodically',
        },
        {
          id: 'job-nature-poll',
          name: 'Omkoi Wildlife Sanctuary Calendar Poll',
          kind: 'nature_poll',
          intervalSec: 300,
          enabled: true,
          lastRunAt: null,
          nextRunAt: now,
          lastStatus: 'idle',
          lastDurationMs: null,
          lastSummary: 'Watches Omkoi opening schedule & daily visitor quotas',
        },
      ];
      for (const job of jobs) this.deps.db.upsertMonitorJob(job);
    }

    if (this.deps.db.listProductVariants().length === 0) {
      await this.runDiscoveryJob('system-bootstrap', {
        userAgent: 'RESERVE-Monitor/0.1 (+self-hosted)',
        timeoutMs: 8000,
        allowLiveNetwork,
      });
    }

    if (this.deps.db.listPurchaseIntents().length === 0) {
      this.deps.db.upsertPurchaseIntent({
        id: 'intent-ps5-pro-primary',
        userId: 'user-owner-1',
        productVariantId: 'var-ps5-pro-2tb',
        maxPriceThb: 30000,
        assistedCartEnabled: true,
        activeCartTargetId: null,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      });
    }

    if (this.deps.db.listNatureTargets().length === 0) {
      this.deps.db.upsertNatureTarget(this.deps.defaultNatureTarget);
      await this.runNaturePollCycle('2026-12', 'system-bootstrap', {
        userAgent: 'RESERVE-Monitor/0.1 (+self-hosted)',
        timeoutMs: 8000,
        allowLiveNetwork,
      });
    }

    if (this.deps.db.listNaturePlans().length === 0) {
      const plan: NatureReservationPlan = {
        id: 'plan-omkoi-dec-2026',
        userId: 'user-owner-1',
        targetId: this.deps.defaultNatureTarget.id,
        preferredDate: '2026-12-05',
        alternativeDates: ['2026-12-06', '2026-12-12'],
        participantCount: 2,
        matchedDate: null,
        status: 'watching',
        preflightChecklist: [],
        lastEvaluatedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      this.deps.db.upsertNaturePlan(plan);
      await this.runNaturePollCycle('2026-12', 'system-bootstrap', {
        userAgent: 'RESERVE-Monitor/0.1 (+self-hosted)',
        timeoutMs: 8000,
        allowLiveNetwork: false,
      });
    }

    this.bootstrapped = true;
  }

  async runDiscoveryJob(
    actorId: string,
    ctx: AdapterExecutionContext,
    htmlOverride?: string,
  ): Promise<{ retailerCount: number; listingCount: number }> {
    const start = Date.now();
    const result = await this.deps.discoveryAdapter.discoverFromSeed(ctx, htmlOverride);
    const now = new Date().toISOString();

    for (const variant of result.variants) {
      this.deps.db.upsertProductVariant(variant);
    }

    const variantsBySlug = new Map(
      this.deps.db.listProductVariants().map((v) => [v.slug, v]),
    );

    const existingRetailers = new Map(
      this.deps.db.listRetailers().map((r) => [r.domain, r]),
    );
    let newRetailers = 0;

    for (const candidate of result.retailers) {
      const existing = existingRetailers.get(candidate.domain);
      if (!existing) newRetailers += 1;

      const retailer: Retailer = {
        id: existing?.id ?? stableId('ret', candidate.domain),
        name: candidate.name,
        domain: candidate.domain,
        country: 'TH',
        seedSource: result.seedUrl,
        storefrontUrl: candidate.storefrontUrl,
        status: candidate.status,
        unsupportedReason: candidate.unsupportedReason,
        supportsCartAssist: candidate.supportsCartAssist,
        officialAuthorized: candidate.officialAuthorized,
        minIntervalSec: existing?.minIntervalSec ?? 120,
        lastDiscoveredAt: now,
        updatedAt: now,
      };
      this.deps.db.upsertRetailer(retailer);

      for (const item of candidate.discoveredListings) {
        const variant = variantsBySlug.get(item.variantSlug);
        if (!variant) continue;
        const listing: MonitoredListing = {
          id: stableId('lst', item.url),
          productVariantId: variant.id,
          retailerId: retailer.id,
          title: item.title,
          url: item.url,
          category: item.category,
          matchedConfidence: item.matchedConfidence,
          currentStatus: 'unknown',
          currentPriceThb: variant.msrpThb,
          currency: 'THB',
          lastCheckedAt: null,
          lastRestockAt: null,
          lastLatencyMs: null,
          lastError: null,
          createdAt: now,
          updatedAt: now,
        };
        this.deps.db.upsertListing(listing);
      }
    }

    const allRetailers = this.deps.db.listRetailers();
    const allListings = this.deps.db.listListings();
    const duration = Date.now() - start;

    this.deps.db.upsertMonitorJob({
      id: 'job-retailer-discovery',
      name: 'Official Thailand Retailer Discovery',
      kind: 'retailer_discovery',
      intervalSec: 21600,
      enabled: true,
      lastRunAt: now,
      nextRunAt: new Date(Date.now() + 21600 * 1000).toISOString(),
      lastStatus: 'ok',
      lastDurationMs: duration,
      lastSummary: `Synced ${allRetailers.length} retailers and ${allListings.length} listings from PlayStation Thailand seed`,
    });

    if (newRetailers > 0) {
      const notif: NotificationEvent = {
        id: `notif-${crypto.randomUUID()}`,
        kind: 'discovery',
        severity: 'info',
        title: `Discovered ${newRetailers} Thailand retailer(s)`,
        message: `Coverage updated: ${allRetailers.filter((r) => r.status === 'monitored').length} monitored, ${allRetailers.filter((r) => r.status === 'unsupported').length} unsupported.`,
        targetUrl: result.seedUrl,
        readAt: null,
        createdAt: now,
      };
      this.deps.db.insertNotification(notif);
      reserveEventBus.publishNotification(notif);
    }

    this.deps.db.insertAuditLog({
      id: `audit-${crypto.randomUUID()}`,
      actorId,
      action: 'discovery.run',
      entityType: 'job',
      entityId: 'job-retailer-discovery',
      detail: `Discovered ${allRetailers.length} retailers (${newRetailers} new)`,
      createdAt: now,
    });

    return { retailerCount: allRetailers.length, listingCount: allListings.length };
  }

  async runStockMonitorCycle(
    actorId: string,
    ctx: AdapterExecutionContext,
  ): Promise<{ checked: number; restocks: number }> {
    const start = Date.now();
    const retailers = new Map(this.deps.db.listRetailers().map((r) => [r.id, r]));
    const listings = this.deps.db.listListings();
    let checked = 0;
    let restocks = 0;

    for (const listing of listings) {
      const retailer = retailers.get(listing.retailerId);
      if (!retailer || retailer.status === 'unsupported') continue;
      const res = await this.stockMonitor.checkListing(listing, ctx);
      checked += 1;
      if (res.restockDetected) restocks += 1;
    }

    const now = new Date().toISOString();
    const duration = Date.now() - start;
    const job: MonitorJob = {
      id: 'job-stock-poll',
      name: 'PS5 Thailand Stock & Price Poll',
      kind: 'stock_poll',
      intervalSec: Number(this.deps.db.getSetting('poll_interval_sec') || '120'),
      enabled: true,
      lastRunAt: now,
      nextRunAt: new Date(Date.now() + 120 * 1000).toISOString(),
      lastStatus: 'ok',
      lastDurationMs: duration,
      lastSummary: `Checked ${checked} active listings (${restocks} restock transitions)`,
    };
    this.deps.db.upsertMonitorJob(job);
    reserveEventBus.publish({ type: 'job_updated', payload: job, emittedAt: now });

    this.deps.db.insertAuditLog({
      id: `audit-${crypto.randomUUID()}`,
      actorId,
      action: 'monitor.stock_cycle',
      entityType: 'job',
      entityId: job.id,
      detail: job.lastSummary,
      createdAt: now,
    });

    return { checked, restocks };
  }

  async runNaturePollCycle(
    monthIso: string,
    actorId: string,
    ctx: AdapterExecutionContext,
    htmlOverride?: string,
  ): Promise<{ matchedCount: number; detectedNotice: string }> {
    const start = Date.now();
    const res = await this.natureService.refreshTargetAndEvaluatePlans(
      this.deps.defaultNatureTarget.id,
      monthIso,
      ctx,
      htmlOverride,
    );
    const now = new Date().toISOString();
    const duration = Date.now() - start;
    const job: MonitorJob = {
      id: 'job-nature-poll',
      name: 'Omkoi Wildlife Sanctuary Calendar Poll',
      kind: 'nature_poll',
      intervalSec: 300,
      enabled: true,
      lastRunAt: now,
      nextRunAt: new Date(Date.now() + 300 * 1000).toISOString(),
      lastStatus: 'ok',
      lastDurationMs: duration,
      lastSummary: `${res.detectedNotice} (${res.matchedPlans.length} plan matches)`,
    };
    this.deps.db.upsertMonitorJob(job);
    reserveEventBus.publish({ type: 'job_updated', payload: job, emittedAt: now });

    this.deps.db.insertAuditLog({
      id: `audit-${crypto.randomUUID()}`,
      actorId,
      action: 'monitor.nature_cycle',
      entityType: 'job',
      entityId: job.id,
      detail: job.lastSummary,
      createdAt: now,
    });

    return { matchedCount: res.matchedPlans.length, detectedNotice: res.detectedNotice };
  }
}
