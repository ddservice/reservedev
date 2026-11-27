import { z } from 'zod';

export const ProductCategorySchema = z.enum(['console', 'bundle', 'accessory']);
export type ProductCategory = z.infer<typeof ProductCategorySchema>;

export const ProductVariantSchema = z.object({
  id: z.string().min(1),
  familyId: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  nameTh: z.string().min(1),
  category: ProductCategorySchema,
  edition: z.string().min(1),
  storageLabel: z.string().min(1),
  msrpThb: z.number().int().nonnegative().nullable(),
  officialUrl: z.string().url(),
});
export type ProductVariant = z.infer<typeof ProductVariantSchema>;

export const RetailerStatusSchema = z.enum([
  'discovered',
  'verified',
  'monitored',
  'unsupported',
]);
export type RetailerStatus = z.infer<typeof RetailerStatusSchema>;

export const RetailerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  domain: z.string().min(1),
  country: z.string().length(2),
  seedSource: z.string().min(1),
  storefrontUrl: z.string().url(),
  status: RetailerStatusSchema,
  unsupportedReason: z.string().nullable(),
  supportsCartAssist: z.boolean(),
  officialAuthorized: z.boolean(),
  minIntervalSec: z.number().int().min(10),
  lastDiscoveredAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Retailer = z.infer<typeof RetailerSchema>;

export const StockStatusSchema = z.enum([
  'in_stock',
  'low_stock',
  'preorder',
  'out_of_stock',
  'blocked_anti_bot',
  'unknown',
  'error',
]);
export type StockStatus = z.infer<typeof StockStatusSchema>;

export const MonitoredListingSchema = z.object({
  id: z.string().min(1),
  productVariantId: z.string().min(1),
  retailerId: z.string().min(1),
  title: z.string().min(1),
  url: z.string().url(),
  category: ProductCategorySchema,
  matchedConfidence: z.number().min(0).max(1),
  currentStatus: StockStatusSchema,
  currentPriceThb: z.number().int().nonnegative().nullable(),
  currency: z.literal('THB'),
  lastCheckedAt: z.string().datetime().nullable(),
  lastRestockAt: z.string().datetime().nullable(),
  lastLatencyMs: z.number().int().nonnegative().nullable(),
  lastError: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type MonitoredListing = z.infer<typeof MonitoredListingSchema>;

export const StockSnapshotSchema = z.object({
  id: z.string().min(1),
  listingId: z.string().min(1),
  status: StockStatusSchema,
  priceThb: z.number().int().nonnegative().nullable(),
  latencyMs: z.number().int().nonnegative(),
  rawEvidence: z.string().max(500),
  checkedAt: z.string().datetime(),
});
export type StockSnapshot = z.infer<typeof StockSnapshotSchema>;

export const CoverageSummarySchema = z.object({
  discovered: z.number().int().nonnegative(),
  verified: z.number().int().nonnegative(),
  monitored: z.number().int().nonnegative(),
  unsupported: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  completeNationwideCoverage: z.literal(false),
  note: z.string(),
});
export type CoverageSummary = z.infer<typeof CoverageSummarySchema>;

export const PurchaseIntentStatusSchema = z.enum([
  'active',
  'paused',
  'fulfilled',
  'cancelled',
]);
export type PurchaseIntentStatus = z.infer<typeof PurchaseIntentStatusSchema>;

export const PurchaseIntentSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  productVariantId: z.string().min(1),
  maxPriceThb: z.number().int().positive().nullable(),
  assistedCartEnabled: z.boolean(),
  activeCartTargetId: z.string().nullable(),
  status: PurchaseIntentStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type PurchaseIntent = z.infer<typeof PurchaseIntentSchema>;

export const CartActionStateSchema = z.enum([
  'queued',
  'prepared',
  'awaiting_user_confirmation',
  'confirmed_for_manual_checkout',
  'cancelled',
  'blocked_gate',
  'failed',
]);
export type CartActionState = z.infer<typeof CartActionStateSchema>;

export const CartActionSchema = z.object({
  id: z.string().min(1),
  intentId: z.string().min(1),
  listingId: z.string().min(1),
  retailerId: z.string().min(1),
  idempotencyKey: z.string().min(8),
  state: CartActionStateSchema,
  targetUrl: z.string().url(),
  priceThb: z.number().int().nonnegative().nullable(),
  requiresHumanConfirmation: z.literal(true),
  note: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type CartAction = z.infer<typeof CartActionSchema>;

export const NatureTargetStatusSchema = z.enum([
  'watching',
  'open_detected',
  'preflight_ready',
  'paused_human_verification',
]);
export type NatureTargetStatus = z.infer<typeof NatureTargetStatusSchema>;

export const NatureReservationTargetSchema = z.object({
  id: z.string().min(1),
  parkCode: z.string().min(1),
  nameTh: z.string().min(1),
  nameEn: z.string().min(1),
  targetUrl: z.string().url(),
  registrationOpensAt: z.string().datetime().nullable(),
  registrationNoticeTh: z.string(),
  seasonStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  seasonEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dailyQuota: z.number().int().positive().nullable(),
  closedWeekdays: z.array(z.number().int().min(0).max(6)),
  status: NatureTargetStatusSchema,
  lastCheckedAt: z.string().datetime().nullable(),
});
export type NatureReservationTarget = z.infer<typeof NatureReservationTargetSchema>;

export const NatureDayStatusSchema = z.enum([
  'open',
  'full',
  'closed_weekday',
  'out_of_season',
  'not_yet_open',
  'unknown',
]);
export type NatureDayStatus = z.infer<typeof NatureDayStatusSchema>;

export const NatureCalendarDaySchema = z.object({
  targetId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: NatureDayStatusSchema,
  remainingQuota: z.number().int().nonnegative().nullable(),
  totalQuota: z.number().int().positive().nullable(),
  note: z.string(),
  checkedAt: z.string().datetime(),
});
export type NatureCalendarDay = z.infer<typeof NatureCalendarDaySchema>;

export const NaturePlanStatusSchema = z.enum([
  'watching',
  'matched_available',
  'preflight_prepared',
  'paused_human_verification',
  'cancelled',
]);
export type NaturePlanStatus = z.infer<typeof NaturePlanStatusSchema>;

export const NatureReservationPlanSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  targetId: z.string().min(1),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  alternativeDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  participantCount: z.number().int().min(1).max(20),
  matchedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  status: NaturePlanStatusSchema,
  preflightChecklist: z.array(z.string()),
  lastEvaluatedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type NatureReservationPlan = z.infer<typeof NatureReservationPlanSchema>;

export const NotificationKindSchema = z.enum([
  'restock',
  'price_drop',
  'nature_available',
  'cart_gate',
  'discovery',
  'system',
]);
export type NotificationKind = z.infer<typeof NotificationKindSchema>;

export const NotificationSeveritySchema = z.enum([
  'info',
  'success',
  'warning',
  'error',
]);
export type NotificationSeverity = z.infer<typeof NotificationSeveritySchema>;

export const NotificationEventSchema = z.object({
  id: z.string().min(1),
  kind: NotificationKindSchema,
  severity: NotificationSeveritySchema,
  title: z.string().min(1),
  message: z.string().min(1),
  targetUrl: z.string().url().nullable(),
  readAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export type NotificationEvent = z.infer<typeof NotificationEventSchema>;

export const MonitorJobSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(['stock_poll', 'retailer_discovery', 'nature_poll']),
  intervalSec: z.number().int().min(15),
  enabled: z.boolean(),
  lastRunAt: z.string().datetime().nullable(),
  nextRunAt: z.string().datetime().nullable(),
  lastStatus: z.enum(['idle', 'running', 'ok', 'partial', 'error']),
  lastDurationMs: z.number().int().nonnegative().nullable(),
  lastSummary: z.string(),
});
export type MonitorJob = z.infer<typeof MonitorJobSchema>;

export const AuditLogSchema = z.object({
  id: z.string().min(1),
  actorId: z.string().min(1),
  action: z.string().min(1),
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  detail: z.string(),
  createdAt: z.string().datetime(),
});
export type AuditLog = z.infer<typeof AuditLogSchema>;

export const AuthUserSchema = z.object({
  id: z.string().min(1),
  username: z.string().min(2),
  displayName: z.string().min(1),
  role: z.enum(['owner', 'operator', 'viewer']),
  createdAt: z.string().datetime(),
});
export type AuthUser = z.infer<typeof AuthUserSchema>;

export interface DiscoveryRetailerCandidate {
  name: string;
  domain: string;
  storefrontUrl: string;
  officialAuthorized: boolean;
  status: RetailerStatus;
  unsupportedReason: string | null;
  supportsCartAssist: boolean;
  discoveredListings: Array<{
    variantSlug: string;
    title: string;
    url: string;
    category: ProductCategory;
    matchedConfidence: number;
  }>;
}

export interface ProductDiscoveryResult {
  seedUrl: string;
  variants: ProductVariant[];
  retailers: DiscoveryRetailerCandidate[];
  fetchedAt: string;
}

export interface StockCheckOutcome {
  status: StockStatus;
  priceThb: number | null;
  latencyMs: number;
  rawEvidence: string;
  error: string | null;
}

export interface AdapterExecutionContext {
  userAgent: string;
  timeoutMs: number;
  allowLiveNetwork: boolean;
}

export interface ProductDiscoveryAdapter {
  readonly id: string;
  discoverFromSeed(ctx: AdapterExecutionContext, htmlOverride?: string): Promise<ProductDiscoveryResult>;
}

export interface RetailerMonitorAdapter {
  readonly id: string;
  supportsDomain(domain: string): boolean;
  checkListing(listing: MonitoredListing, ctx: AdapterExecutionContext): Promise<StockCheckOutcome>;
}

export interface CartPreparationResult {
  outcome: 'awaiting_user_confirmation' | 'blocked_gate' | 'failed';
  targetUrl: string;
  note: string;
}

export interface CartAssistAdapter {
  readonly id: string;
  supportsDomain(domain: string): boolean;
  prepareCart(listing: MonitoredListing, ctx: AdapterExecutionContext): Promise<CartPreparationResult>;
}

export interface NatureAvailabilityReport {
  target: NatureReservationTarget;
  days: NatureCalendarDay[];
  registrationOpen: boolean;
  detectedNotice: string;
  latencyMs: number;
}

export interface NaturePreflightResult {
  status: 'paused_human_verification' | 'blocked_not_open' | 'no_matching_quota';
  matchedDate: string | null;
  checklist: string[];
  note: string;
}

export interface NatureReservationAdapter {
  readonly id: string;
  inspectAvailability(
    target: NatureReservationTarget,
    monthIso: string,
    ctx: AdapterExecutionContext,
    htmlOverride?: string,
  ): Promise<NatureAvailabilityReport>;
  preparePreflight(
    target: NatureReservationTarget,
    plan: NatureReservationPlan,
    days: NatureCalendarDay[],
  ): NaturePreflightResult;
}

export interface OptionalAiEnricher {
  readonly provider: 'none' | 'local';
  classifyListingTitle(rawTitle: string): Promise<{ category: ProductCategory; confidence: number } | null>;
}
