import crypto from 'node:crypto';
import type {
  AdapterExecutionContext,
  MonitoredListing,
  NotificationEvent,
  RetailerMonitorAdapter,
  StockCheckOutcome,
} from '@reserve/contracts';
import type { ReserveDatabase } from '@reserve/db';
import { reserveEventBus } from './event-bus.js';

export class StockMonitorService {
  constructor(
    private readonly db: ReserveDatabase,
    private readonly adapters: RetailerMonitorAdapter[],
  ) {}

  async checkListing(listing: MonitoredListing, ctx: AdapterExecutionContext): Promise<{
    listingId: string;
    outcome: StockCheckOutcome;
    restockDetected: boolean;
  }> {
    const retailer = this.db.listRetailers().find((r) => r.id === listing.retailerId);
    const domain = retailer?.domain ?? new URL(listing.url).hostname;
    const adapter = this.adapters.find((a) => a.supportsDomain(domain));

    if (!adapter || retailer?.status === 'unsupported') {
      const now = new Date().toISOString();
      const outcome: StockCheckOutcome = {
        status: 'unknown',
        priceThb: listing.currentPriceThb,
        latencyMs: 0,
        rawEvidence: 'No supported monitor adapter for domain',
        error: retailer?.unsupportedReason ?? 'Unsupported domain',
      };
      this.db.updateListingCheck({
        id: listing.id,
        status: outcome.status,
        priceThb: outcome.priceThb,
        checkedAt: now,
        restockAt: null,
        latencyMs: 0,
        error: outcome.error,
      });
      return { listingId: listing.id, outcome, restockDetected: false };
    }

    const previousStatus = listing.currentStatus;
    const outcome = await adapter.checkListing(listing, ctx);
    const now = new Date().toISOString();

    const wasUnavailable =
      previousStatus === 'out_of_stock' ||
      previousStatus === 'unknown' ||
      previousStatus === 'error' ||
      previousStatus === 'blocked_anti_bot';
    const isNowAvailable =
      outcome.status === 'in_stock' ||
      outcome.status === 'low_stock' ||
      outcome.status === 'preorder';

    const restockDetected = wasUnavailable && isNowAvailable;

    this.db.updateListingCheck({
      id: listing.id,
      status: outcome.status,
      priceThb: outcome.priceThb,
      checkedAt: now,
      restockAt: restockDetected ? now : null,
      latencyMs: outcome.latencyMs,
      error: outcome.error,
    });

    this.db.insertSnapshot({
      id: `snap-${crypto.randomUUID()}`,
      listingId: listing.id,
      status: outcome.status,
      priceThb: outcome.priceThb,
      latencyMs: outcome.latencyMs,
      rawEvidence: outcome.rawEvidence.slice(0, 500),
      checkedAt: now,
    });

    if (restockDetected) {
      const notification: NotificationEvent = {
        id: `notif-${crypto.randomUUID()}`,
        kind: 'restock',
        severity: 'success',
        title: `Restock detected: ${listing.title}`,
        message: `${retailer?.name ?? domain} status changed ${previousStatus} -> ${outcome.status}${outcome.priceThb ? ` (฿${outcome.priceThb.toLocaleString('en-US')})` : ''}.`,
        targetUrl: listing.url,
        readAt: null,
        createdAt: now,
      };
      this.db.insertNotification(notification);
      reserveEventBus.publishNotification(notification);
    }

    reserveEventBus.publish({
      type: 'stock_updated',
      payload: { listingId: listing.id, status: outcome.status, priceThb: outcome.priceThb },
      emittedAt: now,
    });

    return { listingId: listing.id, outcome, restockDetected };
  }
}
