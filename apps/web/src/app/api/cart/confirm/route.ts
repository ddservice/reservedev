import { NextResponse } from 'next/server';
import { z } from 'zod';
import { CartSafetyError } from '@reserve/core';
import { requireOperator } from '@/lib/server';

const CartActionIdSchema = z.object({
  cartActionId: z.string().min(1),
  action: z.enum(['confirm', 'cancel']),
});

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireOperator(req);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = CartActionIdSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid cart confirmation payload' }, { status: 400 });
  }

  try {
    const updated =
      parsed.data.action === 'confirm'
        ? auth.runtime.cartOrchestrator.confirmManualCheckout(parsed.data.cartActionId, auth.user.id)
        : auth.runtime.cartOrchestrator.cancelCartAction(parsed.data.cartActionId, auth.user.id);
    return NextResponse.json({ action: updated });
  } catch (err) {
    if (err instanceof CartSafetyError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return NextResponse.json({ error: 'Cart state transition failed' }, { status: 500 });
  }
}
