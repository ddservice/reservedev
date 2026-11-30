import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditLog,
  AuthUser,
  CartAction,
  CartActionState,
  CoverageSummary,
  MonitoredListing,
  MonitorJob,
  NatureCalendarDay,
  NatureReservationPlan,
  NatureReservationTarget,
  NotificationEvent,
  ProductVariant,
  PurchaseIntent,
  Retailer,
  StockSnapshot,
} from '@reserve/contracts';

export interface UserWithPassword extends AuthUser {
  passwordHash: string;
}

export class ReserveDatabase {
  public readonly sqlite: DatabaseSync;
  public readonly dbPath: string;

  constructor(dbPath?: string) {
    this.dbPath = dbPath ?? process.env.RESERVE_DB_PATH ?? path.resolve(process.cwd(), 'data', 'reserve.db');
    if (this.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }
    this.sqlite = new DatabaseSync(this.dbPath);
    this.sqlite.exec('PRAGMA journal_mode = WAL;');
    this.sqlite.exec('PRAGMA foreign_keys = ON;');
    this.sqlite.exec('PRAGMA busy_timeout = 5000;');
    this.migrate();
  }

  close(): void {
    this.sqlite.close();
  }

  private migrate(): void {
    this.sqlite.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        role TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS product_variants (
        id TEXT PRIMARY KEY,
        family_id TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        name_th TEXT NOT NULL,
        category TEXT NOT NULL,
        edition TEXT NOT NULL,
        storage_label TEXT NOT NULL,
        msrp_thb INTEGER,
        official_url TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS retailers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        domain TEXT NOT NULL UNIQUE,
        country TEXT NOT NULL,
        seed_source TEXT NOT NULL,
        storefront_url TEXT NOT NULL,
        status TEXT NOT NULL,
        unsupported_reason TEXT,
        supports_cart_assist INTEGER NOT NULL DEFAULT 0,
        official_authorized INTEGER NOT NULL DEFAULT 0,
        min_interval_sec INTEGER NOT NULL DEFAULT 120,
        last_discovered_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS monitored_listings (
        id TEXT PRIMARY KEY,
        product_variant_id TEXT NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
        retailer_id TEXT NOT NULL REFERENCES retailers(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        url TEXT NOT NULL UNIQUE,
        category TEXT NOT NULL,
        matched_confidence REAL NOT NULL,
        current_status TEXT NOT NULL,
        current_price_thb INTEGER,
        currency TEXT NOT NULL DEFAULT 'THB',
        last_checked_at TEXT,
        last_restock_at TEXT,
        last_latency_ms INTEGER,
        last_error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS stock_snapshots (
        id TEXT PRIMARY KEY,
        listing_id TEXT NOT NULL REFERENCES monitored_listings(id) ON DELETE CASCADE,
        status TEXT NOT NULL,
        price_thb INTEGER,
        latency_ms INTEGER NOT NULL,
        raw_evidence TEXT NOT NULL,
        checked_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS purchase_intents (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        product_variant_id TEXT NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
        max_price_thb INTEGER,
        assisted_cart_enabled INTEGER NOT NULL DEFAULT 0,
        active_cart_target_id TEXT,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS cart_actions (
        id TEXT PRIMARY KEY,
        intent_id TEXT NOT NULL REFERENCES purchase_intents(id) ON DELETE CASCADE,
        listing_id TEXT NOT NULL REFERENCES monitored_listings(id) ON DELETE CASCADE,
        retailer_id TEXT NOT NULL REFERENCES retailers(id) ON DELETE CASCADE,
        idempotency_key TEXT NOT NULL UNIQUE,
        state TEXT NOT NULL,
        target_url TEXT NOT NULL,
        price_thb INTEGER,
        requires_human_confirmation INTEGER NOT NULL DEFAULT 1,
        note TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_one_active_per_intent
        ON cart_actions(intent_id)
        WHERE state IN ('queued', 'prepared', 'awaiting_user_confirmation');

      CREATE TABLE IF NOT EXISTS nature_targets (
        id TEXT PRIMARY KEY,
        park_code TEXT NOT NULL UNIQUE,
        name_th TEXT NOT NULL,
        name_en TEXT NOT NULL,
        target_url TEXT NOT NULL,
        registration_opens_at TEXT,
        registration_notice_th TEXT NOT NULL,
        season_start TEXT NOT NULL,
        season_end TEXT NOT NULL,
        daily_quota INTEGER,
        closed_weekdays_json TEXT NOT NULL,
        status TEXT NOT NULL,
        last_checked_at TEXT
      );

      CREATE TABLE IF NOT EXISTS nature_calendar_days (
        target_id TEXT NOT NULL REFERENCES nature_targets(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        status TEXT NOT NULL,
        remaining_quota INTEGER,
        total_quota INTEGER,
        note TEXT NOT NULL,
        checked_at TEXT NOT NULL,
        PRIMARY KEY (target_id, date)
      );

      CREATE TABLE IF NOT EXISTS nature_plans (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        target_id TEXT NOT NULL REFERENCES nature_targets(id) ON DELETE CASCADE,
        preferred_date TEXT NOT NULL,
        alternative_dates_json TEXT NOT NULL,
        participant_count INTEGER NOT NULL,
        matched_date TEXT,
        status TEXT NOT NULL,
        preflight_checklist_json TEXT NOT NULL,
        last_evaluated_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        severity TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        target_url TEXT,
        read_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS monitor_jobs (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        kind TEXT NOT NULL,
        interval_sec INTEGER NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        last_run_at TEXT,
        next_run_at TEXT,
        last_status TEXT NOT NULL,
        last_duration_ms INTEGER,
        last_summary TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        actor_id TEXT NOT NULL,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        detail TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS domain_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        payload TEXT NOT NULL,
        emitted_at TEXT NOT NULL
      );

      INSERT OR IGNORE INTO schema_migrations (version, applied_at)
      VALUES (1, datetime('now'));
      INSERT OR IGNORE INTO schema_migrations (version, applied_at)
      VALUES (2, datetime('now'));
    `);
  }

  backupTo(destinationPath: string): void {
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
    if (fs.existsSync(destinationPath)) {
      fs.unlinkSync(destinationPath);
    }
    this.sqlite.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    const stmt = this.sqlite.prepare('VACUUM INTO ?');
    stmt.run(destinationPath);
  }

  // --- Users & Sessions ---
  upsertUser(user: UserWithPassword): void {
    this.sqlite
      .prepare(
        `INSERT INTO users (id, username, display_name, role, password_hash, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(username) DO UPDATE SET
           display_name = excluded.display_name,
           role = excluded.role`,
      )
      .run(user.id, user.username, user.displayName, user.role, user.passwordHash, user.createdAt);
  }

  getUserByUsername(username: string): UserWithPassword | null {
    const row = this.sqlite
      .prepare('SELECT id, username, display_name, role, password_hash, created_at FROM users WHERE username = ?')
      .get(username) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      username: String(row.username),
      displayName: String(row.display_name),
      role: row.role as AuthUser['role'],
      passwordHash: String(row.password_hash),
      createdAt: String(row.created_at),
    };
  }

  getUserById(id: string): AuthUser | null {
    const row = this.sqlite
      .prepare('SELECT id, username, display_name, role, created_at FROM users WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      username: String(row.username),
      displayName: String(row.display_name),
      role: row.role as AuthUser['role'],
      createdAt: String(row.created_at),
    };
  }

  createSession(id: string, userId: string, expiresAt: string, createdAt: string): void {
    this.sqlite
      .prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
      .run(id, userId, expiresAt, createdAt);
  }

  getSessionUser(sessionId: string, nowIso: string): AuthUser | null {
    const row = this.sqlite
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.role, u.created_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.id = ? AND s.expires_at > ?`,
      )
      .get(sessionId, nowIso) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      username: String(row.username),
      displayName: String(row.display_name),
      role: row.role as AuthUser['role'],
      createdAt: String(row.created_at),
    };
  }

  deleteSession(sessionId: string): void {
    this.sqlite.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
  }

  // --- Product Variants & Retailers & Listings ---
  upsertProductVariant(v: ProductVariant): void {
    this.sqlite
      .prepare(
        `INSERT INTO product_variants (id, family_id, slug, name, name_th, category, edition, storage_label, msrp_thb, official_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(slug) DO UPDATE SET
           name = excluded.name,
           name_th = excluded.name_th,
           category = excluded.category,
           edition = excluded.edition,
           storage_label = excluded.storage_label,
           msrp_thb = excluded.msrp_thb,
           official_url = excluded.official_url`,
      )
      .run(
        v.id,
        v.familyId,
        v.slug,
        v.name,
        v.nameTh,
        v.category,
        v.edition,
        v.storageLabel,
        v.msrpThb,
        v.officialUrl,
      );
  }

  listProductVariants(): ProductVariant[] {
    const rows = this.sqlite
      .prepare('SELECT * FROM product_variants ORDER BY category, name')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      familyId: String(r.family_id),
      slug: String(r.slug),
      name: String(r.name),
      nameTh: String(r.name_th),
      category: r.category as ProductVariant['category'],
      edition: String(r.edition),
      storageLabel: String(r.storage_label),
      msrpThb: r.msrp_thb === null ? null : Number(r.msrp_thb),
      officialUrl: String(r.official_url),
    }));
  }

  upsertRetailer(r: Retailer): void {
    this.sqlite
      .prepare(
        `INSERT INTO retailers (
           id, name, domain, country, seed_source, storefront_url, status,
           unsupported_reason, supports_cart_assist, official_authorized,
           min_interval_sec, last_discovered_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(domain) DO UPDATE SET
           name = excluded.name,
           storefront_url = excluded.storefront_url,
           status = excluded.status,
           unsupported_reason = excluded.unsupported_reason,
           supports_cart_assist = excluded.supports_cart_assist,
           official_authorized = excluded.official_authorized,
           min_interval_sec = excluded.min_interval_sec,
           last_discovered_at = excluded.last_discovered_at,
           updated_at = excluded.updated_at`,
      )
      .run(
        r.id,
        r.name,
        r.domain,
        r.country,
        r.seedSource,
        r.storefrontUrl,
        r.status,
        r.unsupportedReason,
        r.supportsCartAssist ? 1 : 0,
        r.officialAuthorized ? 1 : 0,
        r.minIntervalSec,
        r.lastDiscoveredAt,
        r.updatedAt,
      );
  }

  listRetailers(): Retailer[] {
    const rows = this.sqlite
      .prepare('SELECT * FROM retailers ORDER BY status, name')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      domain: String(r.domain),
      country: String(r.country),
      seedSource: String(r.seed_source),
      storefrontUrl: String(r.storefront_url),
      status: r.status as Retailer['status'],
      unsupportedReason: r.unsupported_reason === null ? null : String(r.unsupported_reason),
      supportsCartAssist: Number(r.supports_cart_assist) === 1,
      officialAuthorized: Number(r.official_authorized) === 1,
      minIntervalSec: Number(r.min_interval_sec),
      lastDiscoveredAt: String(r.last_discovered_at),
      updatedAt: String(r.updated_at),
    }));
  }

  getCoverageSummary(): CoverageSummary {
    const rows = this.sqlite
      .prepare('SELECT status, COUNT(*) AS cnt FROM retailers GROUP BY status')
      .all() as Array<{ status: Retailer['status']; cnt: number }>;
    const counts = { discovered: 0, verified: 0, monitored: 0, unsupported: 0 };
    for (const row of rows) {
      counts[row.status] = Number(row.cnt);
    }
    const total = counts.discovered + counts.verified + counts.monitored + counts.unsupported;
    return {
      ...counts,
      total,
      completeNationwideCoverage: false,
      note: 'Covers official seed and verified adapters only; social-only or gated storefronts remain unmonitored.',
    };
  }

  upsertListing(l: MonitoredListing): void {
    this.sqlite
      .prepare(
        `INSERT INTO monitored_listings (
           id, product_variant_id, retailer_id, title, url, category, matched_confidence,
           current_status, current_price_thb, currency, last_checked_at, last_restock_at,
           last_latency_ms, last_error, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(url) DO UPDATE SET
           title = excluded.title,
           category = excluded.category,
           matched_confidence = excluded.matched_confidence,
           updated_at = excluded.updated_at`,
      )
      .run(
        l.id,
        l.productVariantId,
        l.retailerId,
        l.title,
        l.url,
        l.category,
        l.matchedConfidence,
        l.currentStatus,
        l.currentPriceThb,
        l.currency,
        l.lastCheckedAt,
        l.lastRestockAt,
        l.lastLatencyMs,
        l.lastError,
        l.createdAt,
        l.updatedAt,
      );
  }

  updateListingCheck(params: {
    id: string;
    status: MonitoredListing['currentStatus'];
    priceThb: number | null;
    checkedAt: string;
    restockAt: string | null;
    latencyMs: number;
    error: string | null;
  }): void {
    this.sqlite
      .prepare(
        `UPDATE monitored_listings
         SET current_status = ?,
             current_price_thb = COALESCE(?, current_price_thb),
             last_checked_at = ?,
             last_restock_at = COALESCE(?, last_restock_at),
             last_latency_ms = ?,
             last_error = ?,
             updated_at = ?
         WHERE id = ?`,
      )
      .run(
        params.status,
        params.priceThb,
        params.checkedAt,
        params.restockAt,
        params.latencyMs,
        params.error,
        params.checkedAt,
        params.id,
      );
  }

  listListings(): MonitoredListing[] {
    const rows = this.sqlite
      .prepare('SELECT * FROM monitored_listings ORDER BY category, current_status, title')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapListing(r));
  }

  getListingById(id: string): MonitoredListing | null {
    const row = this.sqlite
      .prepare('SELECT * FROM monitored_listings WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapListing(row) : null;
  }

  private mapListing(r: Record<string, unknown>): MonitoredListing {
    return {
      id: String(r.id),
      productVariantId: String(r.product_variant_id),
      retailerId: String(r.retailer_id),
      title: String(r.title),
      url: String(r.url),
      category: r.category as MonitoredListing['category'],
      matchedConfidence: Number(r.matched_confidence),
      currentStatus: r.current_status as MonitoredListing['currentStatus'],
      currentPriceThb: r.current_price_thb === null ? null : Number(r.current_price_thb),
      currency: 'THB',
      lastCheckedAt: r.last_checked_at === null ? null : String(r.last_checked_at),
      lastRestockAt: r.last_restock_at === null ? null : String(r.last_restock_at),
      lastLatencyMs: r.last_latency_ms === null ? null : Number(r.last_latency_ms),
      lastError: r.last_error === null ? null : String(r.last_error),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  insertSnapshot(s: StockSnapshot): void {
    this.sqlite
      .prepare(
        `INSERT INTO stock_snapshots (id, listing_id, status, price_thb, latency_ms, raw_evidence, checked_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(s.id, s.listingId, s.status, s.priceThb, s.latencyMs, s.rawEvidence, s.checkedAt);
  }

  listSnapshotsForListing(listingId: string, limit = 25): StockSnapshot[] {
    const rows = this.sqlite
      .prepare('SELECT * FROM stock_snapshots WHERE listing_id = ? ORDER BY checked_at DESC LIMIT ?')
      .all(listingId, limit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      listingId: String(r.listing_id),
      status: r.status as StockSnapshot['status'],
      priceThb: r.price_thb === null ? null : Number(r.price_thb),
      latencyMs: Number(r.latency_ms),
      rawEvidence: String(r.raw_evidence),
      checkedAt: String(r.checked_at),
    }));
  }

  // --- Purchase Intents & Assisted Cart ---
  upsertPurchaseIntent(intent: PurchaseIntent): void {
    this.sqlite
      .prepare(
        `INSERT INTO purchase_intents (
           id, user_id, product_variant_id, max_price_thb, assisted_cart_enabled,
           active_cart_target_id, status, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           max_price_thb = excluded.max_price_thb,
           assisted_cart_enabled = excluded.assisted_cart_enabled,
           active_cart_target_id = excluded.active_cart_target_id,
           status = excluded.status,
           updated_at = excluded.updated_at`,
      )
      .run(
        intent.id,
        intent.userId,
        intent.productVariantId,
        intent.maxPriceThb,
        intent.assistedCartEnabled ? 1 : 0,
        intent.activeCartTargetId,
        intent.status,
        intent.createdAt,
        intent.updatedAt,
      );
  }

  listPurchaseIntents(): PurchaseIntent[] {
    const rows = this.sqlite
      .prepare('SELECT * FROM purchase_intents ORDER BY created_at DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapIntent(r));
  }

  getPurchaseIntentById(id: string): PurchaseIntent | null {
    const row = this.sqlite
      .prepare('SELECT * FROM purchase_intents WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapIntent(row) : null;
  }

  private mapIntent(r: Record<string, unknown>): PurchaseIntent {
    return {
      id: String(r.id),
      userId: String(r.user_id),
      productVariantId: String(r.product_variant_id),
      maxPriceThb: r.max_price_thb === null ? null : Number(r.max_price_thb),
      assistedCartEnabled: Number(r.assisted_cart_enabled) === 1,
      activeCartTargetId: r.active_cart_target_id === null ? null : String(r.active_cart_target_id),
      status: r.status as PurchaseIntent['status'],
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  insertCartAction(action: CartAction): void {
    this.sqlite
      .prepare(
        `INSERT INTO cart_actions (
           id, intent_id, listing_id, retailer_id, idempotency_key, state,
           target_url, price_thb, requires_human_confirmation, note, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        action.id,
        action.intentId,
        action.listingId,
        action.retailerId,
        action.idempotencyKey,
        action.state,
        action.targetUrl,
        action.priceThb,
        1,
        action.note,
        action.createdAt,
        action.updatedAt,
      );
  }

  updateCartActionState(id: string, state: CartActionState, note: string, updatedAt: string): void {
    this.sqlite
      .prepare('UPDATE cart_actions SET state = ?, note = ?, updated_at = ? WHERE id = ?')
      .run(state, note, updatedAt, id);
  }

  getCartActionById(id: string): CartAction | null {
    const row = this.sqlite
      .prepare('SELECT * FROM cart_actions WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapCartAction(row) : null;
  }

  getCartActionByIdempotencyKey(key: string): CartAction | null {
    const row = this.sqlite
      .prepare('SELECT * FROM cart_actions WHERE idempotency_key = ?')
      .get(key) as Record<string, unknown> | undefined;
    return row ? this.mapCartAction(row) : null;
  }

  listCartActions(): CartAction[] {
    const rows = this.sqlite
      .prepare('SELECT * FROM cart_actions ORDER BY created_at DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapCartAction(r));
  }

  private mapCartAction(r: Record<string, unknown>): CartAction {
    return {
      id: String(r.id),
      intentId: String(r.intent_id),
      listingId: String(r.listing_id),
      retailerId: String(r.retailer_id),
      idempotencyKey: String(r.idempotency_key),
      state: r.state as CartAction['state'],
      targetUrl: String(r.target_url),
      priceThb: r.price_thb === null ? null : Number(r.price_thb),
      requiresHumanConfirmation: true,
      note: String(r.note),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  // --- Nature Reservation ---
  upsertNatureTarget(t: NatureReservationTarget): void {
    this.sqlite
      .prepare(
        `INSERT INTO nature_targets (
           id, park_code, name_th, name_en, target_url, registration_opens_at,
           registration_notice_th, season_start, season_end, daily_quota,
           closed_weekdays_json, status, last_checked_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(park_code) DO UPDATE SET
           name_th = excluded.name_th,
           name_en = excluded.name_en,
           target_url = excluded.target_url,
           registration_opens_at = excluded.registration_opens_at,
           registration_notice_th = excluded.registration_notice_th,
           season_start = excluded.season_start,
           season_end = excluded.season_end,
           daily_quota = excluded.daily_quota,
           closed_weekdays_json = excluded.closed_weekdays_json,
           status = excluded.status,
           last_checked_at = excluded.last_checked_at`,
      )
      .run(
        t.id,
        t.parkCode,
        t.nameTh,
        t.nameEn,
        t.targetUrl,
        t.registrationOpensAt,
        t.registrationNoticeTh,
        t.seasonStart,
        t.seasonEnd,
        t.dailyQuota,
        JSON.stringify(t.closedWeekdays),
        t.status,
        t.lastCheckedAt,
      );
  }

  listNatureTargets(): NatureReservationTarget[] {
    const rows = this.sqlite
      .prepare('SELECT * FROM nature_targets ORDER BY name_en')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      parkCode: String(r.park_code),
      nameTh: String(r.name_th),
      nameEn: String(r.name_en),
      targetUrl: String(r.target_url),
      registrationOpensAt: r.registration_opens_at === null ? null : String(r.registration_opens_at),
      registrationNoticeTh: String(r.registration_notice_th),
      seasonStart: String(r.season_start),
      seasonEnd: String(r.season_end),
      dailyQuota: r.daily_quota === null ? null : Number(r.daily_quota),
      closedWeekdays: JSON.parse(String(r.closed_weekdays_json)) as number[],
      status: r.status as NatureReservationTarget['status'],
      lastCheckedAt: r.last_checked_at === null ? null : String(r.last_checked_at),
    }));
  }

  upsertNatureCalendarDays(days: NatureCalendarDay[]): void {
    const stmt = this.sqlite.prepare(
      `INSERT INTO nature_calendar_days (target_id, date, status, remaining_quota, total_quota, note, checked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(target_id, date) DO UPDATE SET
         status = excluded.status,
         remaining_quota = excluded.remaining_quota,
         total_quota = excluded.total_quota,
         note = excluded.note,
         checked_at = excluded.checked_at`,
    );
    this.sqlite.exec('BEGIN');
    try {
      for (const d of days) {
        stmt.run(d.targetId, d.date, d.status, d.remainingQuota, d.totalQuota, d.note, d.checkedAt);
      }
      this.sqlite.exec('COMMIT');
    } catch (error) {
      this.sqlite.exec('ROLLBACK');
      throw error;
    }
  }

  listNatureCalendarDays(targetId: string): NatureCalendarDay[] {
    const rows = this.sqlite
      .prepare('SELECT * FROM nature_calendar_days WHERE target_id = ? ORDER BY date ASC')
      .all(targetId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      targetId: String(r.target_id),
      date: String(r.date),
      status: r.status as NatureCalendarDay['status'],
      remainingQuota: r.remaining_quota === null ? null : Number(r.remaining_quota),
      totalQuota: r.total_quota === null ? null : Number(r.total_quota),
      note: String(r.note),
      checkedAt: String(r.checked_at),
    }));
  }

  upsertNaturePlan(plan: NatureReservationPlan): void {
    this.sqlite
      .prepare(
        `INSERT INTO nature_plans (
           id, user_id, target_id, preferred_date, alternative_dates_json,
           participant_count, matched_date, status, preflight_checklist_json,
           last_evaluated_at, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           preferred_date = excluded.preferred_date,
           alternative_dates_json = excluded.alternative_dates_json,
           participant_count = excluded.participant_count,
           matched_date = excluded.matched_date,
           status = excluded.status,
           preflight_checklist_json = excluded.preflight_checklist_json,
           last_evaluated_at = excluded.last_evaluated_at,
           updated_at = excluded.updated_at`,
      )
      .run(
        plan.id,
        plan.userId,
        plan.targetId,
        plan.preferredDate,
        JSON.stringify(plan.alternativeDates),
        plan.participantCount,
        plan.matchedDate,
        plan.status,
        JSON.stringify(plan.preflightChecklist),
        plan.lastEvaluatedAt,
        plan.createdAt,
        plan.updatedAt,
      );
  }

  listNaturePlans(): NatureReservationPlan[] {
    const rows = this.sqlite
      .prepare('SELECT * FROM nature_plans ORDER BY created_at DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      targetId: String(r.target_id),
      preferredDate: String(r.preferred_date),
      alternativeDates: JSON.parse(String(r.alternative_dates_json)) as string[],
      participantCount: Number(r.participant_count),
      matchedDate: r.matched_date === null ? null : String(r.matched_date),
      status: r.status as NatureReservationPlan['status'],
      preflightChecklist: JSON.parse(String(r.preflight_checklist_json)) as string[],
      lastEvaluatedAt: r.last_evaluated_at === null ? null : String(r.last_evaluated_at),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  // --- Notifications, Jobs, Audit, Settings ---
  insertNotification(n: NotificationEvent): void {
    this.sqlite
      .prepare(
        `INSERT INTO notifications (id, kind, severity, title, message, target_url, read_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(n.id, n.kind, n.severity, n.title, n.message, n.targetUrl, n.readAt, n.createdAt);
  }

  listNotifications(limit = 50): NotificationEvent[] {
    const rows = this.sqlite
      .prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      kind: r.kind as NotificationEvent['kind'],
      severity: r.severity as NotificationEvent['severity'],
      title: String(r.title),
      message: String(r.message),
      targetUrl: r.target_url === null ? null : String(r.target_url),
      readAt: r.read_at === null ? null : String(r.read_at),
      createdAt: String(r.created_at),
    }));
  }

  markNotificationRead(id: string, readAt: string): void {
    this.sqlite.prepare('UPDATE notifications SET read_at = ? WHERE id = ?').run(readAt, id);
  }

  upsertMonitorJob(job: MonitorJob): void {
    this.sqlite
      .prepare(
        `INSERT INTO monitor_jobs (
           id, name, kind, interval_sec, enabled, last_run_at, next_run_at,
           last_status, last_duration_ms, last_summary
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           interval_sec = excluded.interval_sec,
           enabled = excluded.enabled,
           last_run_at = excluded.last_run_at,
           next_run_at = excluded.next_run_at,
           last_status = excluded.last_status,
           last_duration_ms = excluded.last_duration_ms,
           last_summary = excluded.last_summary`,
      )
      .run(
        job.id,
        job.name,
        job.kind,
        job.intervalSec,
        job.enabled ? 1 : 0,
        job.lastRunAt,
        job.nextRunAt,
        job.lastStatus,
        job.lastDurationMs,
        job.lastSummary,
      );
  }

  listMonitorJobs(): MonitorJob[] {
    const rows = this.sqlite
      .prepare('SELECT * FROM monitor_jobs ORDER BY id')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      kind: r.kind as MonitorJob['kind'],
      intervalSec: Number(r.interval_sec),
      enabled: Number(r.enabled) === 1,
      lastRunAt: r.last_run_at === null ? null : String(r.last_run_at),
      nextRunAt: r.next_run_at === null ? null : String(r.next_run_at),
      lastStatus: r.last_status as MonitorJob['lastStatus'],
      lastDurationMs: r.last_duration_ms === null ? null : Number(r.last_duration_ms),
      lastSummary: String(r.last_summary),
    }));
  }

  insertAuditLog(log: AuditLog): void {
    this.sqlite
      .prepare(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, detail, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(log.id, log.actorId, log.action, log.entityType, log.entityId, log.detail, log.createdAt);
  }

  listAuditLogs(limit = 50): AuditLog[] {
    const rows = this.sqlite
      .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      actorId: String(r.actor_id),
      action: String(r.action),
      entityType: String(r.entity_type),
      entityId: String(r.entity_id),
      detail: String(r.detail),
      createdAt: String(r.created_at),
    }));
  }

  setSetting(key: string, value: string, updatedAt: string): void {
    this.sqlite
      .prepare(
        `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .run(key, value, updatedAt);
  }

  getSetting(key: string): string | null {
    const row = this.sqlite
      .prepare('SELECT value FROM app_settings WHERE key = ?')
      .get(key) as { value: string } | undefined;
    return row ? row.value : null;
  }

  getAllSettings(): Record<string, string> {
    const rows = this.sqlite.prepare('SELECT key, value FROM app_settings').all() as Array<{ key: string; value: string }>;
    const out: Record<string, string> = {};
    for (const r of rows) out[r.key] = r.value;
    return out;
  }

  // --- Cross-process domain event outbox (worker -> web SSE) ---
  private outboxInsertsSincePrune = 0;

  insertDomainEvent(event: { type: string; payload: unknown; emittedAt: string }): number {
    const result = this.sqlite
      .prepare('INSERT INTO domain_events (type, payload, emitted_at) VALUES (?, ?, ?)')
      .run(event.type, JSON.stringify(event.payload ?? null), event.emittedAt);
    this.outboxInsertsSincePrune += 1;
    if (this.outboxInsertsSincePrune >= 200) {
      this.outboxInsertsSincePrune = 0;
      this.pruneDomainEvents(new Date(Date.now() - 24 * 3600 * 1000).toISOString());
    }
    return Number(result.lastInsertRowid);
  }

  latestDomainEventId(): number {
    const row = this.sqlite.prepare('SELECT MAX(id) AS id FROM domain_events').get() as
      | { id: number | null }
      | undefined;
    return row?.id ?? 0;
  }

  listDomainEventsAfter(
    afterId: number,
    limit = 200,
  ): Array<{ id: number; type: string; payload: unknown; emittedAt: string }> {
    const rows = this.sqlite
      .prepare('SELECT * FROM domain_events WHERE id > ? ORDER BY id ASC LIMIT ?')
      .all(afterId, limit) as Array<Record<string, unknown>>;
    return rows.map((r) => {
      let payload: unknown = null;
      try {
        payload = JSON.parse(String(r.payload));
      } catch {
        payload = null;
      }
      return { id: Number(r.id), type: String(r.type), payload, emittedAt: String(r.emitted_at) };
    });
  }

  pruneDomainEvents(olderThanIso: string): void {
    this.sqlite.prepare('DELETE FROM domain_events WHERE emitted_at < ?').run(olderThanIso);
  }
}
