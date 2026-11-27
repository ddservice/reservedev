import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  assertNoSensitivePaymentFields,
  CartSafetyError,
  SecurityPolicyError,
} from '@reserve/core';
import { requireOperator } from '@/lib/server';

const PrepareCartSchema = z.object({
  intentId: z.string().min(1),
  listingId: z.string().min(1),
  idempotencyKey: z.string().min(8).max(120).optional(),
});

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireOperator(req);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  try {
    assertNoSensitivePaymentFields(body);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof SecurityPolicyError ? err.message : 'Forbidden payment field' },
      { status: 400 },
    );
  }

  const parsed = PrepareCartSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid cart preparation request' }, { status: 400 });
  }

  try {
    const result = await auth.runtime.cartOrchestrator.prepareTarget({
      intentId: parsed.data.intentId,
      listingId: parsed.data.listingId,
      actorId: auth.user.id,
      idempotencyKey: parsed.data.idempotencyKey,
      ctx: {
        userAgent: 'RESERVE-CartAssist/0.1',
        timeoutMs: 8000,
        allowLiveNetwork: false,
      },
    });
    return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
  } catch (err) {
    if (err instanceof CartSafetyError || err instanceof SecurityPolicyError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to prepare cart target' }, { status: 500 });
  }
}
