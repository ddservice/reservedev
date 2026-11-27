import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { assertNoSensitivePaymentFields, SecurityPolicyError } from '@reserve/core';
import { requireOperator } from '@/lib/server';

const CreateIntentSchema = z.object({
  productVariantId: z.string().min(1),
  maxPriceThb: z.number().int().positive().nullable(),
  assistedCartEnabled: z.boolean(),
});

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireOperator(req);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  try {
    assertNoSensitivePaymentFields(body);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof SecurityPolicyError ? err.message : 'Forbidden payload' },
      { status: 400 },
    );
  }

  const parsed = CreateIntentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid purchase intent payload' }, { status: 400 });
  }

  const variant = auth.db.listProductVariants().find((v) => v.id === parsed.data.productVariantId);
  if (!variant) {
    return NextResponse.json({ error: 'Unknown product variant' }, { status: 404 });
  }

  const now = new Date().toISOString();
  const intent = {
    id: `intent-${crypto.randomUUID()}`,
    userId: auth.user.id,
    productVariantId: variant.id,
    maxPriceThb: parsed.data.maxPriceThb,
    assistedCartEnabled: parsed.data.assistedCartEnabled,
    activeCartTargetId: null,
    status: 'active' as const,
    createdAt: now,
    updatedAt: now,
  };
  auth.db.upsertPurchaseIntent(intent);
  auth.db.insertAuditLog({
    id: `audit-${crypto.randomUUID()}`,
    actorId: auth.user.id,
    action: 'intent.create',
    entityType: 'purchase_intent',
    entityId: intent.id,
    detail: `Created purchase intent for ${variant.name} (assistedCart=${intent.assistedCartEnabled})`,
    createdAt: now,
  });

  return NextResponse.json({ intent }, { status: 201 });
}
