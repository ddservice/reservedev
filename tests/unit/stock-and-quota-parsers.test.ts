import { describe, expect, it } from 'vitest';
import {
  checkJsonLdStorefront,
  consoleVariantFromTitle,
  parseJsonLdPage,
  parseShopifyProducts,
  resolveListingVariantSlug,
  RetailerFetcher,
  storefrontFetchUrl,
  summarizeOffers,
  titleMatchesVariant,
} from '../../packages/adapters-playstation/src/index.js';
import {
  OMKOI_DEFAULT_TARGET,
  OmkoiNatureReservationAdapter,
  parseOmkoiQuotaResponse,
} from '../../packages/adapters-nature/src/index.js';

const ctx = { userAgent: 'test', timeoutMs: 2000, allowLiveNetwork: true };

describe('Per-variant console title matching', () => {
  it('maps standalone console titles to the right variant', () => {
    expect(consoleVariantFromTitle('PlayStation®5 Pro Console (CFI-7022) 2TB')).toBe('ps5-pro-2tb');
    expect(consoleVariantFromTitle('PS5 Slim Digital Edition 825GB (CFI-2018B01)')).toBe('ps5-digital-825gb');
    expect(consoleVariantFromTitle('เครื่องเล่นเกม PlayStation 5 Slim 1TB')).toBe('ps5-standard-1tb');
  });

  it('rejects games, accessories, covers and bundles that mention PS5', () => {
    expect(consoleVariantFromTitle('PlayStation®5 GHOST OF YŌTEI: Standard Edition (ECAS-00119)')).toBeNull();
    expect(consoleVariantFromTitle('PlayStation®5 Pro Covers - Marvel’s Wolverine (CFI-ZCS3GZJ)')).toBeNull();
    expect(consoleVariantFromTitle('PlayStation 5 Disc Drive (SLIM) (CFI-ZDD1G)')).toBeNull();
    expect(consoleVariantFromTitle('PlayStation®5 Console - NBA2K26 Bundle (ASIA-00493)')).toBeNull();
    expect(consoleVariantFromTitle('ขาตั้ง PS5 Slim Vertical Stand')).toBeNull();
  });

  it('matches plain DualSense controllers only', () => {
    expect(titleMatchesVariant('DualSense® Wireless Controller – New Version (CFI-ZCT2G)', 'dualsense-wireless-controller')).toBe(true);
    expect(titleMatchesVariant('DualSense Edge Wireless Controller', 'dualsense-wireless-controller')).toBe(false);
    expect(titleMatchesVariant('DualSense Charging Station', 'dualsense-wireless-controller')).toBe(false);
  });
});

describe('Category pages no longer produce false "in stock" for every variant', () => {
  const shopifyFeed = {
    products: [
      { title: 'PlayStation®5 Pro Console (CFI-7022)', handle: 'ps5-pro', variants: [{ available: false, price: '29490.00' }] },
      { title: 'PlayStation®5 Slim Digital Edition (CFI-2018B01)', handle: 'ps5-digital', variants: [{ available: true, price: '15690.00' }] },
      { title: 'DualSense® Wireless Controller', handle: 'ds', variants: [{ available: true, price: '2590.00' }] },
      { title: 'PlayStation®5 Astro Bot (ECAS-00102)', handle: 'astro', variants: [{ available: true, price: '1990.00' }] },
    ],
  };
  const offers = parseShopifyProducts(shopifyFeed, 'https://store.sony.co.th');

  it('reads each variant independently from one feed', () => {
    expect(summarizeOffers(offers, 'ps5-pro-2tb', 'feed', 1).status).toBe('out_of_stock');
    const digital = summarizeOffers(offers, 'ps5-digital-825gb', 'feed', 1);
    expect(digital.status).toBe('in_stock');
    expect(digital.priceThb).toBe(15690);
  });

  it('reports a variant that is not listed as out_of_stock, not in_stock', () => {
    const standard = summarizeOffers(offers, 'ps5-standard-1tb', 'feed', 1);
    expect(standard.status).toBe('out_of_stock');
    expect(standard.rawEvidence).toMatch(/no ps5-standard-1tb product currently listed/);
  });

  it('follows a JSON-LD ItemList to the matching product page and reads its offer', async () => {
    const listHtml = `<script type="application/ld+json">${JSON.stringify({
      '@type': 'ItemList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'PlayStation 5 Pro Console 2TB', url: 'https://www.bnn.in.th/en/p/ps5-pro' },
        { '@type': 'ListItem', position: 2, name: 'Sony DualSense', url: 'https://www.bnn.in.th/en/p/ds' },
      ],
    })}</script><button>Add to cart</button>`;
    const productHtml = `<script type="application/ld+json">${JSON.stringify({
      '@type': 'Product',
      name: 'PlayStation 5 Pro Console 2TB',
      offers: { '@type': 'Offer', price: '29490', availability: 'https://schema.org/InStock' },
    })}</script>`;
    const pages: Record<string, string> = {
      'https://www.bnn.in.th/en/p/console': listHtml,
      'https://www.bnn.in.th/en/p/ps5-pro': productHtml,
    };
    const fakeFetch = (async (url: string) =>
      new Response(pages[url] ?? 'missing', { status: pages[url] ? 200 : 404 })) as unknown as typeof fetch;
    const fetcher = new RetailerFetcher(fakeFetch);

    const pro = await checkJsonLdStorefront(fetcher, 'https://www.bnn.in.th/en/p/console', 'ps5-pro-2tb', ctx);
    expect(pro.status).toBe('in_stock');
    expect(pro.priceThb).toBe(29490);

    // The page-wide "Add to cart" text must not leak into a variant that is not listed.
    const digital = await checkJsonLdStorefront(fetcher, 'https://www.bnn.in.th/en/p/console', 'ps5-digital-825gb', ctx);
    expect(digital.status).toBe('out_of_stock');
  });

  it('returns unknown for client-rendered pages and blocked for challenges', async () => {
    const fakeFetch = (async (url: string) =>
      url.includes('blocked')
        ? new Response('<title>Just a moment...</title>', { status: 403 })
        : new Response('<html><title>Shop</title><div id="root"></div><button>add to cart</button></html>', { status: 200 })) as unknown as typeof fetch;
    const fetcher = new RetailerFetcher(fakeFetch);
    expect((await checkJsonLdStorefront(fetcher, 'https://monline.com/x', 'ps5-pro-2tb', ctx)).status).toBe('unknown');
    expect((await checkJsonLdStorefront(fetcher, 'https://monline.com/blocked', 'ps5-pro-2tb', ctx)).status).toBe('blocked_anti_bot');
  });

  it('parses JSON-LD @graph Product nodes', () => {
    const html = `<script type="application/ld+json">${JSON.stringify({
      '@graph': [{ '@type': 'Product', name: 'PS5 Digital Edition 825GB Console', offers: [{ availability: 'OutOfStock', price: 15690 }] }],
    })}</script>`;
    const page = parseJsonLdPage(html, 'https://example.com/p');
    expect(page.products[0]?.status).toBe('out_of_stock');
  });

  it('resolves variant slugs and strips RESERVE markers before fetching', () => {
    expect(resolveListingVariantSlug({ productVariantId: 'var-ps5-pro-2tb', url: 'https://a.th/x' })).toBe('ps5-pro-2tb');
    expect(resolveListingVariantSlug({ productVariantId: 'other', url: 'https://a.th/x#variant=ps5-digital-825gb' })).toBe('ps5-digital-825gb');
    expect(storefrontFetchUrl('https://a.th/c?page=1&variant=ps5-1tb#variant=ps5-pro-2tb')).toBe('https://a.th/c?page=1');
  });
});

describe('Omkoi live daily quota', () => {
  it('parses remaining seats from check-qty-people responses', () => {
    expect(parseOmkoiQuotaResponse({ data: { qty: 230, qty_people: 90, qty_reserve: 140 } })).toBe(140);
    expect(parseOmkoiQuotaResponse({ data: { qty: 230, qty_people: 229 } })).toBe(1);
    expect(parseOmkoiQuotaResponse({ data: { qty: 230, qty_people: 230, qty_reserve: 0 } })).toBe(0);
    expect(parseOmkoiQuotaResponse({ status: 'error' })).toBeNull();
  });

  it('applies live quota to open days and matches plans only when seats suffice', async () => {
    const requested: string[] = [];
    const fakeFetch = (async (url: string) => {
      const date = new URL(url).searchParams.get('start_date') ?? '';
      requested.push(date);
      const remaining = date === '2099-01-09' ? 5 : date === '2099-01-10' ? 1 : 0;
      return new Response(JSON.stringify({ data: { qty: 230, qty_people: 230 - remaining, qty_reserve: remaining } }));
    }) as unknown as typeof fetch;
    const adapter = new OmkoiNatureReservationAdapter({ fetchImpl: fakeFetch, requestGapMs: 0 });
    // Far-future season so the test never ages past "today".
    const target = { ...OMKOI_DEFAULT_TARGET, seasonStart: '2098-11-12', seasonEnd: '2099-02-14' };
    const report = await adapter.inspectAvailability(target, '2099-01', ctx);

    expect(requested.every((d) => new Date(`${d}T00:00:00Z`).getUTCDay() !== 3)).toBe(true);
    const jan9 = report.days.find((d) => d.date === '2099-01-09');
    const jan10 = report.days.find((d) => d.date === '2099-01-10');
    const jan11 = report.days.find((d) => d.date === '2099-01-11');
    expect(jan9?.remainingQuota).toBe(5);
    expect(jan10?.remainingQuota).toBe(1);
    expect(jan11?.status).toBe('full');

    const plan = {
      id: 'p',
      userId: 'u',
      targetId: target.id,
      preferredDate: '2099-01-10',
      alternativeDates: ['2099-01-11', '2099-01-09'],
      participantCount: 2,
      matchedDate: null,
      status: 'watching' as const,
      preflightChecklist: [],
      lastEvaluatedAt: null,
      createdAt: '',
      updatedAt: '',
    };
    const preflight = adapter.preparePreflight(report.target, plan, report.days);
    expect(preflight.status).toBe('paused_human_verification');
    expect(preflight.matchedDate).toBe('2099-01-09');
  });

  it('never claims a match when the live quota is unknown (offline or API down)', async () => {
    const adapter = new OmkoiNatureReservationAdapter({ requestGapMs: 0 });
    const target = { ...OMKOI_DEFAULT_TARGET, seasonStart: '2098-11-12', seasonEnd: '2099-02-14' };
    const report = await adapter.inspectAvailability(target, '2099-01', { ...ctx, allowLiveNetwork: false });
    expect(report.days.find((d) => d.date === '2099-01-09')?.remainingQuota).toBeNull();
    const preflight = adapter.preparePreflight(
      target,
      {
        id: 'p',
        userId: 'u',
        targetId: target.id,
        preferredDate: '2099-01-09',
        alternativeDates: [],
        participantCount: 1,
        matchedDate: null,
        status: 'watching',
        preflightChecklist: [],
        lastEvaluatedAt: null,
        createdAt: '',
        updatedAt: '',
      },
      report.days,
    );
    expect(preflight.status).toBe('no_matching_quota');
    expect(preflight.matchedDate).toBeNull();
  });
});
