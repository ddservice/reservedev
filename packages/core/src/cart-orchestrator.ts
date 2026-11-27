import crypto from 'node:crypto';
import type {
  AdapterExecutionContext,
  CartAction,
  CartAssistAdapter,
  NotificationEvent,
} from '@reserve/contracts';
import type { ReserveDatabase } from '@reserve/db';
import { reserveEventBus } from './event-bus.js';
import { assertNoSensitivePaymentFields, validateSafeHttpUrl } from './security.js';

export class CartSafetyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CartSafetyError';
  }
}

export class AssistedCartOrchestrator {
  constructor(
    private readonly db: ReserveDatabase,
    private readonly adapters: CartAssistAdapter[],
  ) {}

  async prepareTarget(params: {
    intentId: string;
    listingId: string;
    actorId: string;
    idempotencyKey?: string;
    payloadMetadata?: Record<string, unknown>;
    ctx: AdapterExecutionContext;
  }): Promise<{ action: CartAction; deduplicated: boolean }> {
    if (params.payloadMetadata) {
      assertNoSensitivePaymentFields(params.payloadMetadata);
    }

    const intent = this.db.getPurchaseIntentById(params.intentId);
    if (!intent) throw new CartSafetyError('Purchase intent not found');
    if (intent.status !== 'active') throw new CartSafetyError(`Purchase intent is ${intent.status}`);
    if (!intent.assistedCartEnabled) {
      throw new CartSafetyError('Assisted cart is not explicitly authorized for this purchase intent');
    }

    const listing = this.db.getListingById(params.listingId);
    if (!listing) throw new CartSafetyError('Listing not found');
    validateSafeHttpUrl(listing.url);

    if (intent.maxPriceThb !== null && listing.currentPriceThb !== null && listing.currentPriceThb > intent.maxPriceThb) {
      throw new CartSafetyError(
        `Listing price ฿${listing.currentPriceThb} exceeds intent ceiling ฿${intent.maxPriceThb}`,
      );
    }

    const idempotencyKey =
      params.idempotencyKey ?? `cart:${params.intentId}:${params.listingId}`;
    const existingByKey = this.db.getCartActionByIdempotencyKey(idempotencyKey);
    if (existingByKey) {
      return { action: existingByKey, deduplicated: true };
    }

    const activeActions = this.db
      .listCartActions()
      .filter(
        (a) =>
          a.intentId === params.intentId &&
          (a.state === 'queued' || a.state === 'prepared' || a.state === 'awaiting_user_confirmation'),
      );
    if (activeActions.length > 0) {
      throw new CartSafetyError(
        'Intent already has an active cart target. Cancel or complete it before switching targets.',
      );
    }

    const retailer = this.db.listRetailers().find((r) => r.id === listing.retailerId);
    if (!retailer || retailer.status === 'unsupported' || !retailer.supportsCartAssist) {
      throw new CartSafetyError('Retailer does not support authorized assisted cart preparation');
    }

    const now = new Date().toISOString();
    const action: CartAction = {
      id: `cart-${crypto.randomUUID()}`,
      intentId: intent.id,
      listingId: listing.id,
      retailerId: retailer.id,
      idempotencyKey,
      state: 'queued',
      targetUrl: listing.url,
      priceThb: listing.currentPriceThb,
      requiresHumanConfirmation: true,
      note: 'Queued for authorized cart preparation; payment requires manual confirmation.',
      createdAt: now,
      updatedAt: now,
    };

    this.db.insertCartAction(action);
    this.db.upsertPurchaseIntent({
      ...intent,
      activeCartTargetId: action.id,
      updatedAt: now,
    });

    const adapter = this.adapters.find((a) => a.supportsDomain(retailer.domain));
    if (!adapter) {
      this.db.updateCartActionState(
        action.id,
        'awaiting_user_confirmation',
        'Prepared product checkout URL for manual user confirmation.',
        now,
      );
    } else {
      const result = await adapter.prepareCart(listing, params.ctx);
      const nextState =
        result.outcome === 'awaiting_user_confirmation'
          ? 'awaiting_user_confirmation'
          : result.outcome === 'blocked_gate'
            ? 'blocked_gate'
            : 'failed';
      this.db.updateCartActionState(action.id, nextState, result.note, new Date().toISOString());
    }

    const updated = this.db.getCartActionById(action.id)!;

    this.db.insertAuditLog({
      id: `audit-${crypto.randomUUID()}`,
      actorId: params.actorId,
      action: 'cart.prepare',
      entityType: 'cart_action',
      entityId: updated.id,
      detail: `Prepared assisted cart (${updated.state}) for ${listing.title}`,
      createdAt: updated.updatedAt,
    });

    const notif: NotificationEvent = {
      id: `notif-${crypto.randomUUID()}`,
      kind: 'cart_gate',
      severity: updated.state === 'awaiting_user_confirmation' ? 'warning' : 'info',
      title: `Confirmation required: ${listing.title}`,
      message: `${retailer.name} cart prepared (${updated.state}). Review price and confirm manually before payment.`,
      targetUrl: updated.targetUrl,
      readAt: null,
      createdAt: updated.updatedAt,
    };
    this.db.insertNotification(notif);
    reserveEventBus.publishNotification(notif);
    reserveEventBus.publish({ type: 'cart_updated', payload: updated, emittedAt: updated.updatedAt });

    return { action: updated, deduplicated: false };
  }

  confirmManualCheckout(cartActionId: string, actorId: string): CartAction {
    const action = this.db.getCartActionById(cartActionId);
    if (!action) throw new CartSafetyError('Cart action not found');
    if (action.state !== 'awaiting_user_confirmation') {
      throw new CartSafetyError(`Cannot confirm cart action in state "${action.state}"`);
    }
    const now = new Date().toISOString();
    this.db.updateCartActionState(
      action.id,
      'confirmed_for_manual_checkout',
      'User confirmed summary; handed off to user browser for manual payment.',
      now,
    );
    const intent = this.db.getPurchaseIntentById(action.intentId);
    if (intent) {
      this.db.upsertPurchaseIntent({
        ...intent,
        activeCartTargetId: null,
        status: 'fulfilled',
        updatedAt: now,
      });
    }
    this.db.insertAuditLog({
      id: `audit-${crypto.randomUUID()}`,
      actorId,
      action: 'cart.confirm_handoff',
      entityType: 'cart_action',
      entityId: action.id,
      detail: 'User explicitly confirmed assisted cart handoff before payment',
      createdAt: now,
    });
    const updated = this.db.getCartActionById(action.id)!;
    reserveEventBus.publish({ type: 'cart_updated', payload: updated, emittedAt: now });
    return updated;
  }

  cancelCartAction(cartActionId: string, actorId: string): CartAction {
    const action = this.db.getCartActionById(cartActionId);
    if (!action) throw new CartSafetyError('Cart action not found');
    const now = new Date().toISOString();
    this.db.updateCartActionState(action.id, 'cancelled', 'Cancelled by operator.', now);
    const intent = this.db.getPurchaseIntentById(action.intentId);
    if (intent && intent.activeCartTargetId === action.id) {
      this.db.upsertPurchaseIntent({
        ...intent,
        activeCartTargetId: null,
        updatedAt: now,
      });
    }
    this.db.insertAuditLog({
      id: `audit-${crypto.randomUUID()}`,
      actorId,
      action: 'cart.cancel',
      entityType: 'cart_action',
      entityId: action.id,
      detail: 'Cancelled assisted cart target lock',
      createdAt: now,
    });
    const updated = this.db.getCartActionById(action.id)!;
    reserveEventBus.publish({ type: 'cart_updated', payload: updated, emittedAt: now });
    return updated;
  }
}
