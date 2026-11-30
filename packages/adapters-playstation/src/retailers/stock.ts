import type { AdapterExecutionContext, StockCheckOutcome, StockStatus } from '@reserve/contracts';
import { sanitizeUntrustedText, validateSafeHttpUrl } from '@reserve/core';

/**
 * Per-variant stock detection for Thailand retailers.
 *
 * Retailer "listing" URLs usually point at a category page that shows many products.
 * Reading generic "add to cart" text on such a page would mark every variant as in
 * stock, so each strategy below first isolates the products whose titles match the
 * monitored variant, then reads availability for those products only. When a page
 * exposes no machine-readable product data the result is `unknown`, never a guess.
 */

export interface RetailerProductOffer {
  title: string;
  url: string | null;
  status: StockStatus;
  priceThb: number | null;
}

const NON_CONSOLE_PATTERN =
  /cover|ฝาครอบ|disc\s*drive|ดิสก์ไดรฟ์|stand|ขาตั้ง|controller|dualsense|จอย|portal|pulse|headset|earbuds|หูฟัง|charging|แท่นชาร์จ|remote|รีโมท|vr2|camera|กล้อง|stick module|adapter|cable|สาย|case|กระเป๋า|bag|software|\b(ecas|elas|asia|plas)-\d|bundle|ชุดเครื่อง|แถม|พร้อมเกม|\+/i;

const CONSOLE_MARKER_PATTERN =
  /console|คอนโซล|เครื่องเล่นเกม|เครื่อง\s*ps5|\bcfi-[127]\d{3}|\bslim\b|digital\s*edition|ดิจิทัล|\bps5\s*pro\b|playstation\s*5\s*pro|\b(1tb|825gb|2tb)\b/i;

function normalizeTitle(raw: string): string {
  return sanitizeUntrustedText(raw, 300)
    .replace(/[®™©]/g, '')
    .replace(/playstation\s*5/gi, 'playstation 5')
    .replace(/playstation5/gi, 'playstation 5')
    .toLowerCase();
}

/** Returns the canonical variant slug for a standalone console title, or null. */
export function consoleVariantFromTitle(rawTitle: string): string | null {
  const t = normalizeTitle(rawTitle);
  const isPs5Family = /\bps5\b|playstation 5/.test(t);
  if (!isPs5Family) return null;
  if (NON_CONSOLE_PATTERN.test(t)) return null;
  if (!CONSOLE_MARKER_PATTERN.test(t)) return null;
  if (/\bpro\b|2tb|cfi-7\d{3}/.test(t)) return 'ps5-pro-2tb';
  if (/digital|ดิจิทัล|825gb|cfi-\d{4}\s*b/.test(t)) return 'ps5-digital-825gb';
  return 'ps5-standard-1tb';
}

/** Strict title match between a retailer product and the monitored variant. */
export function titleMatchesVariant(rawTitle: string, variantSlug: string): boolean {
  if (variantSlug === 'dualsense-wireless-controller') {
    const t = normalizeTitle(rawTitle);
    return /dualsense/.test(t) && !/edge|charging|ชาร์จ|station|bundle|ชุดเครื่อง|cover|cable|\+/.test(t);
  }
  return consoleVariantFromTitle(rawTitle) === variantSlug;
}

export function availabilityToStatus(raw: unknown): StockStatus {
  const v = String(raw ?? '').toLowerCase();
  if (/limitedavailability/.test(v)) return 'low_stock';
  if (/instock|in_stock|onlineonly|instoreonly/.test(v)) return 'in_stock';
  if (/preorder|presale/.test(v)) return 'preorder';
  if (/outofstock|out_of_stock|soldout|discontinued|backorder/.test(v)) return 'out_of_stock';
  return 'unknown';
}

function toPriceThb(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Math.round(Number(String(raw).replace(/[^\d.]/g, '')));
  return Number.isFinite(n) && n >= 100 && n <= 200000 ? n : null;
}

const STATUS_RANK: Record<StockStatus, number> = {
  in_stock: 6,
  low_stock: 5,
  preorder: 4,
  out_of_stock: 3,
  unknown: 2,
  blocked_anti_bot: 1,
  error: 0,
};

/** Aggregates matched offers into one outcome: best availability wins, lowest price among those. */
export function summarizeOffers(
  offers: RetailerProductOffer[],
  variantSlug: string,
  sourceLabel: string,
  latencyMs: number,
): StockCheckOutcome {
  const matched = offers.filter((o) => titleMatchesVariant(o.title, variantSlug));
  if (matched.length === 0) {
    return {
      status: 'out_of_stock',
      priceThb: null,
      latencyMs,
      rawEvidence: `${sourceLabel}: no ${variantSlug} product currently listed (${offers.length} products scanned)`,
      error: null,
    };
  }
  const best = Math.max(...matched.map((o) => STATUS_RANK[o.status]));
  const top = matched.filter((o) => STATUS_RANK[o.status] === best);
  const prices = top.map((o) => o.priceThb).filter((p): p is number => p !== null);
  const priceThb = prices.length ? Math.min(...prices) : null;
  const status = top[0]?.status ?? 'unknown';
  const titles = top
    .slice(0, 3)
    .map((o) => sanitizeUntrustedText(o.title, 80))
    .join('; ');
  return {
    status,
    priceThb,
    latencyMs,
    rawEvidence: `${sourceLabel}: ${matched.length} matching product(s) -> ${status}${priceThb ? ` (฿${priceThb})` : ''} [${titles}]`,
    error: null,
  };
}

// ---------------------------------------------------------------------------
// Parsers (pure, testable with fixtures)
// ---------------------------------------------------------------------------

interface ShopifyProductsJson {
  products?: Array<{
    title?: string;
    handle?: string;
    variants?: Array<{ title?: string; available?: boolean; price?: string | number }>;
  }>;
}

/** Shopify `/products.json` feed (Sony Store Thailand). */
export function parseShopifyProducts(json: unknown, origin: string): RetailerProductOffer[] {
  const products = (json as ShopifyProductsJson)?.products ?? [];
  const offers: RetailerProductOffer[] = [];
  for (const p of products) {
    if (!p?.title) continue;
    const variants = p.variants ?? [];
    const available = variants.filter((v) => v.available === true);
    const priced = (available.length ? available : variants)
      .map((v) => toPriceThb(v.price))
      .filter((n): n is number => n !== null);
    offers.push({
      title: p.title,
      url: p.handle ? `${origin}/products/${encodeURIComponent(p.handle)}` : null,
      status: variants.length === 0 ? 'unknown' : available.length > 0 ? 'in_stock' : 'out_of_stock',
      priceThb: priced.length ? Math.min(...priced) : null,
    });
  }
  return offers;
}

interface MagentoProductsJson {
  data?: {
    products?: {
      items?: Array<{
        name?: string;
        url_key?: string;
        stock_status?: string;
        price_range?: { minimum_price?: { final_price?: { value?: number } } };
      }>;
    };
  };
}

/** Magento PWA GraphQL `products(search:)` response (.life / Dotlife). */
export function parseMagentoProducts(json: unknown, origin: string): RetailerProductOffer[] {
  const items = (json as MagentoProductsJson)?.data?.products?.items ?? [];
  return items
    .filter((i) => i?.name)
    .map((i) => ({
      title: String(i.name),
      url: i.url_key ? `${origin}/${encodeURIComponent(i.url_key)}.html` : null,
      status: availabilityToStatus(i.stock_status),
      priceThb: toPriceThb(i.price_range?.minimum_price?.final_price?.value),
    }));
}

function collectJsonLdNodes(html: string): unknown[] {
  const nodes: unknown[] = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      const parsed: unknown = JSON.parse(m[1] ?? '');
      const stack: unknown[] = [parsed];
      while (stack.length) {
        const node = stack.pop();
        if (Array.isArray(node)) {
          stack.push(...node);
        } else if (node && typeof node === 'object') {
          nodes.push(node);
          const graph = (node as Record<string, unknown>)['@graph'];
          if (graph) stack.push(graph);
        }
      }
    } catch {
      // Ignore malformed JSON-LD from untrusted pages
    }
  }
  return nodes;
}

function hasType(node: unknown, type: string): boolean {
  const t = (node as Record<string, unknown>)?.['@type'];
  return Array.isArray(t) ? t.includes(type) : t === type;
}

export interface JsonLdPageData {
  products: RetailerProductOffer[];
  listItems: Array<{ title: string; url: string }>;
}

/** Extracts schema.org Product offers and ItemList entries from a retailer page. */
export function parseJsonLdPage(html: string, pageUrl: string): JsonLdPageData {
  const products: RetailerProductOffer[] = [];
  const listItems: Array<{ title: string; url: string }> = [];

  for (const node of collectJsonLdNodes(html)) {
    const rec = node as Record<string, unknown>;
    if (hasType(node, 'Product') && typeof rec.name === 'string') {
      const offersRaw = rec.offers;
      const offers = (Array.isArray(offersRaw) ? offersRaw : [offersRaw]).filter(Boolean) as Array<
        Record<string, unknown>
      >;
      const statuses = offers.map((o) => availabilityToStatus(o.availability));
      const best = statuses.sort((a, b) => STATUS_RANK[b] - STATUS_RANK[a])[0] ?? 'unknown';
      const prices = offers
        .map((o) => toPriceThb(o.price ?? o.lowPrice))
        .filter((n): n is number => n !== null);
      products.push({
        title: rec.name,
        url: typeof rec.url === 'string' ? rec.url : pageUrl,
        status: best,
        priceThb: prices.length ? Math.min(...prices) : null,
      });
    }
    if (hasType(node, 'ItemList') && Array.isArray(rec.itemListElement)) {
      for (const el of rec.itemListElement as Array<Record<string, unknown>>) {
        const item = (el.item as Record<string, unknown> | undefined) ?? el;
        const name = item.name ?? el.name;
        const url = item.url ?? el.url;
        if (typeof name === 'string' && typeof url === 'string') {
          listItems.push({ title: name, url });
        }
      }
    }
  }
  return { products, listItems };
}

export function isAntiBotResponse(status: number, body: string): boolean {
  return (
    status === 403 ||
    status === 429 ||
    /cf-browser-verification|cf-challenge|captcha|just a moment|access denied|attention required/i.test(
      body.slice(0, 20000),
    )
  );
}

// ---------------------------------------------------------------------------
// Network strategies
// ---------------------------------------------------------------------------

type FetchLike = typeof fetch;

interface CachedResponse {
  status: number;
  body: string;
  expiresAt: number;
}

/**
 * Small per-process cache so the 3-4 variant listings of one retailer share a single
 * request per cycle instead of hammering the same storefront.
 */
export class RetailerFetcher {
  private readonly cache = new Map<string, CachedResponse>();

  constructor(
    private readonly fetchImpl: FetchLike = (input, init) => fetch(input, init),
    private readonly ttlMs = 45_000,
  ) {}

  async get(url: string, ctx: AdapterExecutionContext, accept = 'text/html,application/json'): Promise<{ status: number; body: string }> {
    const safe = validateSafeHttpUrl(url);
    const cached = this.cache.get(safe);
    if (cached && cached.expiresAt > Date.now()) return cached;
    const res = await this.fetchImpl(safe, {
      headers: {
        'User-Agent': ctx.userAgent,
        Accept: accept,
        'Accept-Language': 'th-TH,th;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(ctx.timeoutMs),
    });
    const body = await res.text();
    const entry = { status: res.status, body, expiresAt: Date.now() + this.ttlMs };
    this.cache.set(safe, entry);
    if (this.cache.size > 200) {
      for (const [k, v] of this.cache) if (v.expiresAt <= Date.now()) this.cache.delete(k);
    }
    return entry;
  }
}

function blockedOutcome(status: number, latencyMs: number, label: string): StockCheckOutcome {
  return {
    status: 'blocked_anti_bot',
    priceThb: null,
    latencyMs,
    rawEvidence: `${label}: HTTP ${status} anti-bot or challenge detected; halted safely`,
    error: 'Blocked by anti-bot or rate-limit challenge',
  };
}

export async function checkShopifyStore(
  fetcher: RetailerFetcher,
  origin: string,
  variantSlug: string,
  ctx: AdapterExecutionContext,
): Promise<StockCheckOutcome> {
  const start = Date.now();
  const offers: RetailerProductOffer[] = [];
  for (let page = 1; page <= 4; page += 1) {
    const { status, body } = await fetcher.get(
      `${origin}/products.json?limit=250&page=${page}`,
      ctx,
      'application/json',
    );
    if (isAntiBotResponse(status, body)) return blockedOutcome(status, Date.now() - start, origin);
    if (status !== 200) throw new Error(`Shopify feed HTTP ${status}`);
    const pageOffers = parseShopifyProducts(JSON.parse(body), origin);
    offers.push(...pageOffers);
    if (pageOffers.length < 250) break;
  }
  return summarizeOffers(offers, variantSlug, 'Shopify product feed', Date.now() - start);
}

export async function checkMagentoStore(
  fetcher: RetailerFetcher,
  origin: string,
  variantSlug: string,
  ctx: AdapterExecutionContext,
): Promise<StockCheckOutcome> {
  const start = Date.now();
  const search = variantSlug === 'dualsense-wireless-controller' ? 'DualSense' : 'PlayStation 5';
  const query = `{products(search:${JSON.stringify(search)},pageSize:100){items{name url_key stock_status price_range{minimum_price{final_price{value}}}}}}`;
  const { status, body } = await fetcher.get(
    `${origin}/graphql?query=${encodeURIComponent(query)}`,
    ctx,
    'application/json',
  );
  if (isAntiBotResponse(status, body)) return blockedOutcome(status, Date.now() - start, origin);
  if (status !== 200) throw new Error(`Magento GraphQL HTTP ${status}`);
  return summarizeOffers(parseMagentoProducts(JSON.parse(body), origin), variantSlug, 'Magento catalog', Date.now() - start);
}

function sameSite(a: string, b: string): boolean {
  const base = (h: string) => h.toLowerCase().replace(/^www\./, '');
  return base(new URL(a).hostname) === base(new URL(b).hostname);
}

export async function checkJsonLdStorefront(
  fetcher: RetailerFetcher,
  pageUrl: string,
  variantSlug: string,
  ctx: AdapterExecutionContext,
): Promise<StockCheckOutcome> {
  const start = Date.now();
  const { status, body } = await fetcher.get(pageUrl, ctx);
  if (isAntiBotResponse(status, body)) return blockedOutcome(status, Date.now() - start, new URL(pageUrl).hostname);
  if (status !== 200) throw new Error(`Storefront HTTP ${status}`);

  const page = parseJsonLdPage(body, pageUrl);
  const matchingProducts = page.products.filter((p) => titleMatchesVariant(p.title, variantSlug));
  if (matchingProducts.length > 0) {
    return summarizeOffers(page.products, variantSlug, 'schema.org Product', Date.now() - start);
  }

  if (page.listItems.length > 0) {
    const candidates = page.listItems
      .filter((i) => titleMatchesVariant(i.title, variantSlug))
      .filter((i) => {
        try {
          return sameSite(validateSafeHttpUrl(i.url), pageUrl);
        } catch {
          return false;
        }
      })
      .slice(0, 3);
    if (candidates.length === 0) {
      return summarizeOffers(
        page.listItems.map((i) => ({ title: i.title, url: i.url, status: 'unknown' as StockStatus, priceThb: null })),
        variantSlug,
        'schema.org ItemList',
        Date.now() - start,
      );
    }
    const offers: RetailerProductOffer[] = [];
    for (const candidate of candidates) {
      const detail = await fetcher.get(candidate.url, ctx);
      if (isAntiBotResponse(detail.status, detail.body)) {
        return blockedOutcome(detail.status, Date.now() - start, new URL(candidate.url).hostname);
      }
      const productPage = parseJsonLdPage(detail.body, candidate.url);
      const product = productPage.products[0];
      offers.push({
        title: candidate.title,
        url: candidate.url,
        status: product?.status ?? 'unknown',
        priceThb: product?.priceThb ?? null,
      });
    }
    return summarizeOffers(offers, variantSlug, 'schema.org ItemList -> Product', Date.now() - start);
  }

  const titleMatch = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return {
    status: 'unknown',
    priceThb: null,
    latencyMs: Date.now() - start,
    rawEvidence: `${titleMatch?.[1] ? sanitizeUntrustedText(titleMatch[1], 100) : 'Page'}: no machine-readable product data (client-rendered storefront)`,
    error: 'Storefront renders products client-side; per-variant stock cannot be read without a browser adapter',
  };
}
