import { NextResponse } from 'next/server';
import { getReserveRuntime } from '@/lib/server';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const { db } = await getReserveRuntime();
  const coverage = db.getCoverageSummary();
  return NextResponse.json({
    status: 'ok',
    service: 'reserve-web',
    aiProvider: db.getSetting('ai_provider') ?? 'none',
    coverage,
    timestamp: new Date().toISOString(),
  });
}
