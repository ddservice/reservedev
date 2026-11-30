import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireOperator } from '@/lib/server';

const JobRunSchema = z.object({
  kind: z.enum(['stock_poll', 'retailer_discovery', 'nature_poll']),
  allowLiveNetwork: z.boolean().optional(),
  monthIso: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireOperator(req);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = JobRunSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid job trigger request' }, { status: 400 });
  }

  const ctx = {
    userAgent: 'RESERVE-Console/0.1 (+self-hosted)',
    timeoutMs: 8000,
    allowLiveNetwork: parsed.data.allowLiveNetwork ?? process.env.RESERVE_LIVE_NETWORK === 'true',
  };

  if (parsed.data.kind === 'retailer_discovery') {
    const res = await auth.runtime.runDiscoveryJob(auth.user.id, ctx);
    return NextResponse.json({ ok: true, result: res });
  }
  if (parsed.data.kind === 'nature_poll') {
    const res = await auth.runtime.runNaturePollCycle(
      parsed.data.monthIso ?? auth.runtime.getNatureMonthsToPoll()[0] ?? '2026-12',
      auth.user.id,
      ctx,
    );
    return NextResponse.json({ ok: true, result: res });
  }
  const res = await auth.runtime.runStockMonitorCycle(auth.user.id, ctx);
  return NextResponse.json({ ok: true, result: res });
}
