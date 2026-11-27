import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { RetailerMonitorAdapter } from '@reserve/contracts';
import { ReserveDatabase } from '../../packages/db/src/index.js';
import { CartSafetyError, ReserveRuntime } from '../../packages/core/src/index.js';
import {
  PlayStationThailandDiscoveryAdapter,
  ThailandCartAssistAdapter,
} from '../../packages/adapters-playstation/src/index.js';
import {
  OMKOI_DEFAULT_TARGET,
  OmkoiNatureReservationAdapter,
} from '../../packages/adapters-nature/src/index.js';

describe('Integration: Runtime, Restock Detection, Cart Safeguards, and Backup/Restore', () => {
  it('enforces single active cart target, idempotency, restock notification, and atomic SQLite backup', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reserve-int-'));
    const dbPath = path.join(tmpDir, 'reserve.db');
    const backupPath = path.join(tmpDir, 'backup.db');

    const stubMonitor: RetailerMonitorAdapter = {
      id: 'stub-mon',
      supportsDomain: () => true,
      async checkListing(listing) {
        return {
          status: listing.url.includes('sony') ? 'in_stock' : 'out_of_stock',
          priceThb: 29490,
          latencyMs: 15,
          rawEvidence: 'Stubbed stock transition',
          error: null,
        };
      },
    };

    const db = new ReserveDatabase(dbPath);
    const runtime = new ReserveRuntime({
      db,
      discoveryAdapter: new PlayStationThailandDiscoveryAdapter(),
      monitorAdapters: [stubMonitor],
      cartAdapters: [new ThailandCartAssistAdapter()],
      natureAdapter: new OmkoiNatureReservationAdapter(),
      defaultNatureTarget: OMKOI_DEFAULT_TARGET,
    });

    await runtime.bootstrap(false);

    // Coverage never claims complete nationwide coverage
    const coverage = db.getCoverageSummary();
    expect(coverage.completeNationwideCoverage).toBe(false);
    expect(coverage.monitored).toBeGreaterThan(0);
    expect(coverage.unsupported).toBeGreaterThan(0);

    // Run stock poll -> Sony listing transitions unknown -> in_stock -> emits restock notification
    const cycle = await runtime.runStockMonitorCycle('user-owner-1', {
      userAgent: 'test',
      timeoutMs: 1000,
      allowLiveNetwork: false,
    });
    expect(cycle.restocks).toBeGreaterThan(0);
    expect(db.listNotifications().some((n) => n.kind === 'restock')).toBe(true);

    // Assisted cart: prepare first target
    const sonyListings = db
      .listListings()
      .filter((l) => l.url.includes('store.sony.co.th'));
    expect(sonyListings.length).toBeGreaterThanOrEqual(2);

    const first = await runtime.cartOrchestrator.prepareTarget({
      intentId: 'intent-ps5-pro-primary',
      listingId: sonyListings[0]!.id,
      actorId: 'user-owner-1',
      ctx: { userAgent: 'test', timeoutMs: 1000, allowLiveNetwork: false },
    });
    expect(first.deduplicated).toBe(false);
    expect(first.action.state).toBe('awaiting_user_confirmation');

    // Duplicate idempotency call returns existing action without duplicating
    const dup = await runtime.cartOrchestrator.prepareTarget({
      intentId: 'intent-ps5-pro-primary',
      listingId: sonyListings[0]!.id,
      actorId: 'user-owner-1',
      ctx: { userAgent: 'test', timeoutMs: 1000, allowLiveNetwork: false },
    });
    expect(dup.deduplicated).toBe(true);
    expect(dup.action.id).toBe(first.action.id);

    // Attempting a second different target while active throws CartSafetyError
    await expect(
      runtime.cartOrchestrator.prepareTarget({
        intentId: 'intent-ps5-pro-primary',
        listingId: sonyListings[1]!.id,
        actorId: 'user-owner-1',
        ctx: { userAgent: 'test', timeoutMs: 1000, allowLiveNetwork: false },
      }),
    ).rejects.toThrow(CartSafetyError);

    // Explicit manual checkout confirmation transitions cleanly
    const confirmed = runtime.cartOrchestrator.confirmManualCheckout(
      first.action.id,
      'user-owner-1',
    );
    expect(confirmed.state).toBe('confirmed_for_manual_checkout');

    // Backup & restore verification
    db.backupTo(backupPath);
    db.close();

    expect(fs.existsSync(backupPath)).toBe(true);
    const restoredDb = new ReserveDatabase(backupPath);
    expect(restoredDb.listProductVariants().length).toBeGreaterThanOrEqual(3);
    expect(restoredDb.listCartActions().some((a) => a.state === 'confirmed_for_manual_checkout')).toBe(
      true,
    );
    restoredDb.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
