import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireOperator } from '@/lib/server';

const RefreshMonthSchema = z.object({
  monthIso: z.string().regex(/^\d{4}-\d{2}$/),
  allowLiveNetwork: z.boolean().optional(),
});

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireOperator(req);
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => null);
  const parsed = RefreshMonthSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid month format (expected YYYY-MM)' }, { status: 400 });
  }

  const result = await auth.runtime.runNaturePollCycle(parsed.data.monthIso, auth.user.id, {
    userAgent: 'RESERVE-Nature/0.1',
    timeoutMs: 8000,
    allowLiveNetwork: parsed.data.allowLiveNetwork ?? false,
  });

  return NextResponse.json({
    ok: true,
    result,
    days: auth.db.listNatureCalendarDays('nature-omkoi'),
  });
}
