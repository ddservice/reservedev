import type {
  AdapterExecutionContext,
  CartAssistAdapter,
  CartPreparationResult,
  DiscoveryRetailerCandidate,
  MonitoredListing,
  ProductDiscoveryAdapter,
  ProductDiscoveryResult,
  ProductVariant,
  RetailerMonitorAdapter,
  StockCheckOutcome,
  StockStatus,
} from '@reserve/contracts';
import {
  sanitizeUntrustedText,
  validateSafeHttpUrl,
} from '@reserve/core';
import {
  checkJsonLdStorefront,
  checkMagentoStore,
  checkShopifyStore,
  RetailerFetcher,
} from './retailers/stock.js';

export * from './retailers/stock.js';

export const PS5_TH_SEED_URL = 'https://www.playstation.com/th-th/ps5/buy-now/';

export const PS5_TH_RETAILER_FRAGMENTS = [
  {
    variantSlug: 'ps5-standard-1tb',
    path: '/content/global_pdc/apac/locales/th/th-th/local/retailers/core-products/ps5-console/jcr:content/root/container/retailers.html',
  },
  {
    variantSlug: 'ps5-digital-825gb',
    path: '/content/global_pdc/apac/locales/th/th-th/local/retailers/core-products/ps5-digital-edition/jcr:content/root/container/retailers.html',
  },
  {
    variantSlug: 'ps5-pro-2tb',
    path: '/content/global_pdc/apac/locales/th/th-th/local/retailers/core-products/ps5-pro/jcr:content/root/container/retailers.html',
  },
] as const;

export const CANONICAL_PS5_TH_VARIANTS: ProductVariant[] = [
  {
    id: 'var-ps5-standard-1tb',
    familyId: 'ps5',
    slug: 'ps5-standard-1tb',
    name: 'PlayStation 5 Console (1TB Disc)',
    nameTh: 'คอนโซล PS5 - 1TB',
    category: 'console',
    edition: 'Standard Disc',
    storageLabel: '1TB',
    msrpThb: 18690,
    officialUrl: PS5_TH_SEED_URL,
  },
  {
    id: 'var-ps5-digital-825gb',
    familyId: 'ps5',
    slug: 'ps5-digital-825gb',
    name: 'PlayStation 5 Digital Edition (825GB)',
    nameTh: 'PS5 Digital Edition - 825GB',
    category: 'console',
    edition: 'Digital Edition',
    storageLabel: '825GB',
    msrpThb: 15690,
    officialUrl: PS5_TH_SEED_URL,
  },
  {
    id: 'var-ps5-pro-2tb',
    familyId: 'ps5',
    slug: 'ps5-pro-2tb',
    name: 'PlayStation 5 Pro (2TB)',
    nameTh: 'PS5 Pro - 2TB',
    category: 'console',
    edition: 'Pro',
    storageLabel: '2TB',
    msrpThb: 29490,
    officialUrl: PS5_TH_SEED_URL,
  },
  {
    id: 'var-ps5-bundle-dual',
    familyId: 'ps5',
    slug: 'ps5-bundle-dual',
    name: 'PlayStation 5 DualSense Bundle',
    nameTh: 'ชุดเครื่อง PS5 พร้อมคอนโทรลเลอร์ DualSense เพิ่มเติม',
    category: 'bundle',
    edition: 'Two-Controller Bundle',
    storageLabel: '1TB',
    msrpThb: 20990,
    officialUrl: PS5_TH_SEED_URL,
  },
  {
    id: 'var-ps5-dualsense',
    familyId: 'ps5',
    slug: 'dualsense-wireless-controller',
    name: 'DualSense Wireless Controller',
    nameTh: 'คอนโทรลเลอร์ไร้สาย DualSense',
    category: 'accessory',
    edition: 'Accessory',
    storageLabel: 'N/A',
    msrpThb: 2590,
    officialUrl: 'https://www.playstation.com/th-th/accessories/dualsense-wireless-controller/',
  },
];

interface KnownRetailerRule {
  match: RegExp;
  name: string;
  domainKey: (url: URL) => string;
  status: DiscoveryRetailerCandidate['status'];
  unsupportedReason: string | null;
  supportsCartAssist: boolean;
}

const KNOWN_TH_RETAILER_RULES: KnownRetailerRule[] = [
  {
    match: /store\.sony\.co\.th/i,
    name: 'Sony Store Online Thailand',
    domainKey: (u) => u.hostname.toLowerCase(),
    status: 'monitored',
    unsupportedReason: null,
    supportsCartAssist: true,
  },
  {
    match: /powerbuy\.co\.th/i,
    name: 'Power Buy',
    domainKey: (u) => u.hostname.toLowerCase(),
    status: 'monitored',
    unsupportedReason: null,
    supportsCartAssist: true,
  },
  {
    match: /bnn\.in\.th/i,
    name: 'BaNANA (BNN)',
    domainKey: (u) => u.hostname.toLowerCase(),
    status: 'monitored',
    unsupportedReason: null,
    supportsCartAssist: true,
  },
  {
    match: /monline\.com/i,
    name: 'M Online (Power Mall)',
    domainKey: (u) => u.hostname.toLowerCase(),
    status: 'monitored',
    unsupportedReason: null,
    supportsCartAssist: true,
  },
  {
    match: /dotlife\.store/i,
    name: '.life (Dotlife)',
    domainKey: (u) => u.hostname.toLowerCase(),
    status: 'monitored',
    unsupportedReason: null,
    supportsCartAssist: true,
  },
  {
    match: /ais\.th/i,
    name: 'AIS Online Store',
    domainKey: (u) => u.hostname.toLowerCase(),
    status: 'verified',
    unsupportedReason: null,
    supportsCartAssist: false,
  },
  {
    match: /lazada\.co\.th/i,
    name: 'Lazada PlayStation Flagship',
    domainKey: (u) => u.hostname.toLowerCase(),
    status: 'discovered',
    unsupportedReason: 'Marketplace shortlink requires anti-bot verification before direct scraping',
    supportsCartAssist: false,
  },
  {
    match: /facebook\.com\/GameshopConceptStore/i,
    name: 'Gameshop Concept Store',
    domainKey: () => 'facebook.com/gameshopconceptstore',
    status: 'unsupported',
    unsupportedReason: 'Official PlayStation partner uses a Facebook Page (requires login/anti-bot wall)',
    supportsCartAssist: false,
  },
  {
    match: /facebook\.com\/GameStartShop/i,
    name: 'GameStart',
    domainKey: () => 'facebook.com/gamestartshop',
    status: 'unsupported',
    unsupportedReason: 'Official PlayStation partner uses a Facebook Page (requires login/anti-bot wall)',
    supportsCartAssist: false,
  },
  {
    match: /facebook\.com\/gcornersgameshop/i,
    name: 'Gcorners',
    domainKey: () => 'facebook.com/gcornersgameshop',
    status: 'unsupported',
    unsupportedReason: 'Official PlayStation partner uses a Facebook Page (requires login/anti-bot wall)',
    supportsCartAssist: false,
  },
  {
    match: /facebook\.com\/OpensourceRama9/i,
    name: 'Opensource Rama 9',
    domainKey: () => 'facebook.com/opensourcerama9',
    status: 'unsupported',
    unsupportedReason: 'Official PlayStation partner uses a Facebook Page (requires login/anti-bot wall)',
    supportsCartAssist: false,
  },
  {
    match: /facebook\.com\/siamgameshop/i,
    name: 'Siam Game Shop',
    domainKey: () => 'facebook.com/siamgameshop',
    status: 'unsupported',
    unsupportedReason: 'Official PlayStation partner uses a Facebook Page (requires login/anti-bot wall)',
    supportsCartAssist: false,
  },
  {
    match: /facebook\.com\/plawarnstore/i,
    name: 'Plawarn Store',
    domainKey: () => 'facebook.com/plawarnstore',
    status: 'unsupported',
    unsupportedReason: 'Official PlayStation partner uses a Facebook Page (requires login/anti-bot wall)',
    supportsCartAssist: false,
  },
];

const SEED_FALLBACK_RETAILER_URLS = [
  'https://store.sony.co.th/collections/playstation',
  'https://www.powerbuy.co.th/en/category/game-vr/game-console/playstation-5',
  'https://www.bnn.in.th/en/p/gaming-gear/console/playstation-0',
  'https://monline.com/th/brand-product/play-station-sony/play-station-5',
  'https://www.dotlife.store/digital-lifestyle/gaming-toy/gaming-console.html?page=1&brand%5Bfilter%5D=SONY%2C481',
  'https://www.ais.th/consumers/store/accessories/sony',
  'https://s.lazada.co.th/s.oWmhf',
  'https://www.facebook.com/GameshopConceptStore',
  'https://www.facebook.com/GameStartShop',
  'https://www.facebook.com/gcornersgameshop',
  'https://www.facebook.com/OpensourceRama9/',
  'https://www.facebook.com/siamgameshop',
  'https://www.facebook.com/plawarnstore',
];

export function extractRetailerUrlsFromPlayStationHtml(html: string): string[] {
  const urls = new Set<string>();
  for (const match of html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)) {
    const raw = match[1];
    if (!raw) continue;
    if (/playstation\.com|sony\.net|onetrust|cookielaw|sie\.com|twitter\.com|instagram\.com|youtube\.com|apple\.com|google\.com/i.test(raw)) {
      continue;
    }
    if (/facebook\.com\/PlayStationThai/i.test(raw)) continue;
    try {
      urls.add(validateSafeHttpUrl(raw));
    } catch {
      // Skip malformed or unsafe URLs from untrusted HTML
    }
  }
  return [...urls];
}

function buildListingsForRetailer(
  rule: KnownRetailerRule,
  storefrontUrl: string,
): DiscoveryRetailerCandidate['discoveredListings'] {
  if (rule.status === 'unsupported') return [];

  if (rule.match.test('store.sony.co.th')) {
    return [
      {
        variantSlug: 'ps5-standard-1tb',
        title: 'Sony Store PlayStation 5 Console (1TB Disc)',
        url: 'https://store.sony.co.th/collections/playstation?variant=ps5-1tb',
        category: 'console',
        matchedConfidence: 0.96,
      },
      {
        variantSlug: 'ps5-digital-825gb',
        title: 'Sony Store PS5 Digital Edition (825GB)',
        url: 'https://store.sony.co.th/collections/playstation?variant=ps5-digital-825gb',
        category: 'console',
        matchedConfidence: 0.96,
      },
      {
        variantSlug: 'ps5-pro-2tb',
        title: 'Sony Store PlayStation 5 Pro Console (2TB)',
        url: 'https://store.sony.co.th/collections/playstation?variant=ps5-pro-2tb',
        category: 'console',
        matchedConfidence: 0.96,
      },
      {
        variantSlug: 'dualsense-wireless-controller',
        title: 'DualSense Wireless Controller (White)',
        url: 'https://store.sony.co.th/collections/playstation?variant=dualsense',
        category: 'accessory',
        matchedConfidence: 0.95,
      },
    ];
  }

  // One listing per console variant. The standard listing keeps the bare storefront URL
  // (stable id for existing databases); the others carry a `#variant=` marker that is
  // stripped before fetching.
  const consoleVariants = CANONICAL_PS5_TH_VARIANTS.filter((v) => v.category === 'console');
  return consoleVariants.map((variant) => ({
    variantSlug: variant.slug,
    title: `${rule.name} — ${variant.name}`,
    url:
      variant.slug === 'ps5-standard-1tb'
        ? storefrontUrl
        : `${storefrontUrl.split('#')[0]}#variant=${variant.slug}`,
    category: 'console' as const,
    matchedConfidence: 0.9,
  }));
}

export class PlayStationThailandDiscoveryAdapter implements ProductDiscoveryAdapter {
  public readonly id = 'playstation-th';

  async discoverFromSeed(
    ctx: AdapterExecutionContext,
    htmlOverride?: string,
  ): Promise<ProductDiscoveryResult> {
    const collectedUrls = new Set<string>();

    if (htmlOverride) {
      for (const u of extractRetailerUrlsFromPlayStationHtml(htmlOverride)) {
        collectedUrls.add(u);
      }
    } else if (ctx.allowLiveNetwork) {
      try {
        const res = await fetch(PS5_TH_SEED_URL, {
          headers: { 'User-Agent': ctx.userAgent, 'Accept-Language': 'th-TH,th;q=0.9,en;q=0.8' },
          signal: AbortSignal.timeout(ctx.timeoutMs),
        });
        if (res.ok) {
          const html = await res.text();
          for (const u of extractRetailerUrlsFromPlayStationHtml(html)) {
            collectedUrls.add(u);
          }
          for (const frag of PS5_TH_RETAILER_FRAGMENTS) {
            const fragUrl = new URL(frag.path, 'https://www.playstation.com').toString();
            const fRes = await fetch(fragUrl, {
              headers: { 'User-Agent': ctx.userAgent },
              signal: AbortSignal.timeout(ctx.timeoutMs),
            });
            if (fRes.ok) {
              const fHtml = await fRes.text();
              for (const u of extractRetailerUrlsFromPlayStationHtml(fHtml)) {
                collectedUrls.add(u);
              }
            }
          }
        }
      } catch {
        // Fallback below preserves official verified seed baseline without claiming live crawl
      }
    }

    if (collectedUrls.size === 0) {
      for (const u of SEED_FALLBACK_RETAILER_URLS) collectedUrls.add(u);
    }

    const retailers: DiscoveryRetailerCandidate[] = [];
    const seenDomains = new Set<string>();

    for (const rawUrl of collectedUrls) {
      const parsed = new URL(rawUrl);
      const known = KNOWN_TH_RETAILER_RULES.find((r) => r.match.test(rawUrl));
      const domain = known ? known.domainKey(parsed) : parsed.hostname.toLowerCase();
      if (seenDomains.has(domain)) continue;
      seenDomains.add(domain);

      if (known) {
        retailers.push({
          name: known.name,
          domain,
          storefrontUrl: rawUrl,
          officialAuthorized: true,
          status: known.status,
          unsupportedReason: known.unsupportedReason,
          supportsCartAssist: known.supportsCartAssist,
          discoveredListings: buildListingsForRetailer(known, rawUrl),
        });
      } else {
        retailers.push({
          name: sanitizeUntrustedText(parsed.hostname.replace(/^www\./, ''), 80),
          domain,
          storefrontUrl: rawUrl,
          officialAuthorized: false,
          status: 'discovered',
          unsupportedReason: 'Newly discovered external domain pending verification',
          supportsCartAssist: false,
          discoveredListings: [],
        });
      }
    }

    return {
      seedUrl: PS5_TH_SEED_URL,
      variants: CANONICAL_PS5_TH_VARIANTS,
      retailers,
      fetchedAt: new Date().toISOString(),
    };
  }
}

/**
 * Parses sanitized availability & THB price signals from retailer HTML.
 */
export function parseRetailerHtml(
  html: string,
  statusCode = 200,
  latencyMs = 0,
): StockCheckOutcome {
  const lower = html.toLowerCase();
  if (
    statusCode === 403 ||
    statusCode === 429 ||
    /cf-browser-verification|captcha|recaptcha|just a moment|access denied/i.test(lower)
  ) {
    return {
      status: 'blocked_anti_bot',
      priceThb: null,
      latencyMs,
      rawEvidence: `HTTP ${statusCode}: anti-bot or challenge detected; halted safely`,
      error: 'Blocked by anti-bot or rate-limit challenge',
    };
  }

  let status: StockStatus = 'unknown';
  if (/schema\.org\/instock|"availability"\s*:\s*"https?:\/\/schema\.org\/instock"|add to cart|หยิบใส่ตะกร้า|สั่งซื้อเลย|in stock/i.test(lower)) {
    status = 'in_stock';
  } else if (/preorder|pre-order|สั่งจองล่วงหน้า/i.test(lower)) {
    status = 'preorder';
  } else if (/outofstock|out of stock|sold out|สินค้าหมด|หมดชั่วคราว/i.test(lower)) {
    status = 'out_of_stock';
  }

  let priceThb: number | null = null;
  const jsonPrice = html.match(/"price"\s*:\s*"?(\d{4,6}(?:\.\d{1,2})?)"?/i);
  const thbMatch = html.match(/(?:฿|THB|ราคา)\s*([1-9]\d{0,2}(?:,\d{3})+|\d{4,6})/i);
  const rawNum = jsonPrice?.[1] ?? thbMatch?.[1];
  if (rawNum) {
    const parsedPrice = Math.round(Number(rawNum.replace(/,/g, '')));
    if (Number.isFinite(parsedPrice) && parsedPrice >= 500 && parsedPrice <= 150000) {
      priceThb = parsedPrice;
    }
  }

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const evidenceTitle = titleMatch?.[1] ? sanitizeUntrustedText(titleMatch[1], 140) : 'HTML parsed';

  return {
    status,
    priceThb,
    latencyMs,
    rawEvidence: `${evidenceTitle} -> ${status}${priceThb ? ` (฿${priceThb})` : ''}`,
    error: null,
  };
}

const VARIANT_SLUG_BY_ID = new Map(CANONICAL_PS5_TH_VARIANTS.map((v) => [v.id, v.slug]));

/** Resolves which canonical variant a monitored listing tracks. */
export function resolveListingVariantSlug(listing: Pick<MonitoredListing, 'productVariantId' | 'url'>): string {
  const byId = VARIANT_SLUG_BY_ID.get(listing.productVariantId);
  if (byId) return byId;
  try {
    const u = new URL(listing.url);
    const fromHash = new URLSearchParams(u.hash.replace(/^#/, '')).get('variant');
    if (fromHash) return fromHash;
  } catch {
    // fall through
  }
  return 'ps5-standard-1tb';
}

/** Removes RESERVE's own variant marker (`#variant=` / legacy `?variant=`) before fetching. */
export function storefrontFetchUrl(listingUrl: string): string {
  const u = new URL(listingUrl);
  u.hash = '';
  u.searchParams.delete('variant');
  return u.toString();
}

type StockStrategy = 'shopify' | 'magento' | 'jsonld';

const DOMAIN_STRATEGIES: Record<string, StockStrategy> = {
  'store.sony.co.th': 'shopify',
  'www.dotlife.store': 'magento',
  'www.powerbuy.co.th': 'jsonld',
  'www.bnn.in.th': 'jsonld',
  'monline.com': 'jsonld',
  'www.ais.th': 'jsonld',
};

export class ThailandRetailerMonitorAdapter implements RetailerMonitorAdapter {
  public readonly id = 'th-retailers';
  private readonly fetcher: RetailerFetcher;

  constructor(fetchImpl?: typeof fetch) {
    this.fetcher = new RetailerFetcher(fetchImpl);
  }

  supportsDomain(domain: string): boolean {
    return domain.toLowerCase() in DOMAIN_STRATEGIES;
  }

  async checkListing(
    listing: MonitoredListing,
    ctx: AdapterExecutionContext,
  ): Promise<StockCheckOutcome> {
    validateSafeHttpUrl(listing.url);
    const start = Date.now();
    if (!ctx.allowLiveNetwork) {
      return {
        status: listing.currentStatus,
        priceThb: listing.currentPriceThb,
        latencyMs: 0,
        rawEvidence: 'Offline mode (RESERVE_LIVE_NETWORK is not true): no request sent, status unchanged',
        error: null,
      };
    }

    const url = new URL(listing.url);
    const strategy = DOMAIN_STRATEGIES[url.hostname.toLowerCase()] ?? 'jsonld';
    const variantSlug = resolveListingVariantSlug(listing);

    try {
      switch (strategy) {
        case 'shopify':
          return await checkShopifyStore(this.fetcher, url.origin, variantSlug, ctx);
        case 'magento':
          return await checkMagentoStore(this.fetcher, url.origin, variantSlug, ctx);
        default:
          return await checkJsonLdStorefront(this.fetcher, storefrontFetchUrl(listing.url), variantSlug, ctx);
      }
    } catch (error) {
      return {
        status: 'error',
        priceThb: listing.currentPriceThb,
        latencyMs: Date.now() - start,
        rawEvidence: `${strategy} check failed`,
        error: error instanceof Error ? sanitizeUntrustedText(error.message, 200) : 'Unknown error',
      };
    }
  }
}

export class ThailandCartAssistAdapter implements CartAssistAdapter {
  public readonly id = 'th-cart-assist';

  private readonly supportedDomains = new Set([
    'store.sony.co.th',
    'www.powerbuy.co.th',
    'www.bnn.in.th',
    'monline.com',
    'www.dotlife.store',
  ]);

  supportsDomain(domain: string): boolean {
    return this.supportedDomains.has(domain.toLowerCase());
  }

  async prepareCart(
    listing: MonitoredListing,
    _ctx: AdapterExecutionContext,
  ): Promise<CartPreparationResult> {
    const safeUrl = validateSafeHttpUrl(listing.url);
    if (listing.currentStatus === 'blocked_anti_bot') {
      return {
        outcome: 'blocked_gate',
        targetUrl: safeUrl,
        note: 'Retailer returned an anti-bot or login gate; manual browser session required.',
      };
    }
    return {
      outcome: 'awaiting_user_confirmation',
      targetUrl: safeUrl,
      note: `Prepared authorized handoff URL for ${listing.title}. Confirm summary before opening checkout & payment.`,
    };
  }
}
