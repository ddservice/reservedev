import { describe, expect, it } from 'vitest';
import {
  parseRetailerHtml,
  PlayStationThailandDiscoveryAdapter,
  ThailandCartAssistAdapter,
  ThailandRetailerMonitorAdapter,
} from '../../packages/adapters-playstation/src/index.js';
import {
  buildOmkoiMonthCalendar,
  OMKOI_DEFAULT_TARGET,
  OmkoiNatureReservationAdapter,
} from '../../packages/adapters-nature/src/index.js';

describe('Adapter Contracts: PlayStation Thailand', () => {
  it('discovers official Thailand retailers and separates supported vs unsupported', async () => {
    const sampleHtml = `
      <a href="https://store.sony.co.th/collections/playstation">Sony Store</a>
      <a href="https://www.powerbuy.co.th/en/category/game-vr/game-console/playstation-5">Power Buy</a>
      <a href="https://www.bnn.in.th/en/p/gaming-gear/console/playstation-0">BNN</a>
      <a href="https://www.facebook.com/GameStartShop">GameStart</a>
    `;
    const adapter = new PlayStationThailandDiscoveryAdapter();
    const res = await adapter.discoverFromSeed(
      { userAgent: 'test', timeoutMs: 2000, allowLiveNetwork: false },
      sampleHtml,
    );
    expect(res.variants.some((v) => v.category === 'console')).toBe(true);
    expect(res.variants.some((v) => v.category === 'bundle')).toBe(true);
    expect(res.variants.some((v) => v.category === 'accessory')).toBe(true);
    expect(res.retailers.find((r) => r.domain === 'store.sony.co.th')?.status).toBe('monitored');
    expect(res.retailers.find((r) => r.domain === 'facebook.com/gamestartshop')?.status).toBe(
      'unsupported',
    );
  });

  it('parses Thai in-stock, out-of-stock, and anti-bot challenge responses safely', () => {
    const inStock = parseRetailerHtml(
      '<title>PS5 Pro | Sony Store</title><button>หยิบใส่ตะกร้า</button><span>฿29,490</span>',
      200,
      42,
    );
    expect(inStock.status).toBe('in_stock');
    expect(inStock.priceThb).toBe(29490);

    const oos = parseRetailerHtml(
      '<title>PS5</title><div>สินค้าหมด</div>',
      200,
      30,
    );
    expect(oos.status).toBe('out_of_stock');

    const blocked = parseRetailerHtml('<div>Just a moment... cf-browser-verification</div>', 403, 18);
    expect(blocked.status).toBe('blocked_anti_bot');
  });

  it('supports monitor & cart-assist contracts without bypassing gates', async () => {
    const monitor = new ThailandRetailerMonitorAdapter();
    expect(monitor.supportsDomain('store.sony.co.th')).toBe(true);
    expect(monitor.supportsDomain('facebook.com/gamestartshop')).toBe(false);

    const cart = new ThailandCartAssistAdapter();
    const prep = await cart.prepareCart(
      {
        id: 'lst-1',
        productVariantId: 'var-ps5-pro-2tb',
        retailerId: 'ret-1',
        title: 'PS5 Pro',
        url: 'https://store.sony.co.th/collections/playstation',
        category: 'console',
        matchedConfidence: 0.95,
        currentStatus: 'in_stock',
        currentPriceThb: 29490,
        currency: 'THB',
        lastCheckedAt: null,
        lastRestockAt: null,
        lastLatencyMs: null,
        lastError: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      { userAgent: 'test', timeoutMs: 2000, allowLiveNetwork: false },
    );
    expect(prep.outcome).toBe('awaiting_user_confirmation');
  });
});

describe('Adapter Contracts: Omkoi Nature Reservation', () => {
  it('selects preferred or fallback open date and pauses before human verification', async () => {
    const adapter = new OmkoiNatureReservationAdapter();
    const days = buildOmkoiMonthCalendar(
      OMKOI_DEFAULT_TARGET,
      '2026-12',
      '2026-11-27T05:00:00.000Z',
      { '2026-12-05': 0, '2026-12-06': 18 },
    );

    const preflight = adapter.preparePreflight(
      OMKOI_DEFAULT_TARGET,
      {
        id: 'plan-1',
        userId: 'user-1',
        targetId: OMKOI_DEFAULT_TARGET.id,
        preferredDate: '2026-12-05', // full (0 remaining)
        alternativeDates: ['2026-12-02', '2026-12-06'], // Dec 2 is Wed closed, Dec 6 has 18 slots
        participantCount: 4,
        matchedDate: null,
        status: 'watching',
        preflightChecklist: [],
        lastEvaluatedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      days,
      '2026-11-27',
    );

    expect(preflight.status).toBe('paused_human_verification');
    expect(preflight.matchedDate).toBe('2026-12-06');
    expect(preflight.checklist.some((s) => s.includes('reCAPTCHA'))).toBe(true);
  });
});
