import { NextResponse } from 'next/server';
import { getReserveRuntime } from '@/lib/server';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const { db } = await getReserveRuntime();
  return NextResponse.json({
    snapshots: db.listSnapshotsForListing(id, 25),
  });
}
