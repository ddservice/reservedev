import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireOperator } from '@/lib/server';

const CreateNaturePlanSchema = z.object({
  targetId: z.string().min(1),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  alternativeDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(5),
  participantCount: z.number().int().min(1).max(20),
});

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireOperator(req);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = CreateNaturePlanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid nature reservation plan payload' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const plan = {
    id: `plan-${crypto.randomUUID()}`,
    userId: auth.user.id,
    targetId: parsed.data.targetId,
    preferredDate: parsed.data.preferredDate,
    alternativeDates: parsed.data.alternativeDates,
    participantCount: parsed.data.participantCount,
    matchedDate: null,
    status: 'watching' as const,
    preflightChecklist: [],
    lastEvaluatedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  auth.db.upsertNaturePlan(plan);

  const monthIso = parsed.data.preferredDate.slice(0, 7);
  await auth.runtime.runNaturePollCycle(monthIso, auth.user.id, {
    userAgent: 'RESERVE-Nature/0.1',
    timeoutMs: 8000,
    allowLiveNetwork: false,
  });

  const saved = auth.db.listNaturePlans().find((p) => p.id === plan.id) ?? plan;
  return NextResponse.json({ plan: saved }, { status: 201 });
}
