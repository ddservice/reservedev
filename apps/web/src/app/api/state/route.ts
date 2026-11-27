import { NextResponse } from 'next/server';
import { getAuthenticatedUser, getReserveRuntime } from '@/lib/server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<NextResponse> {
  const { db } = await getReserveRuntime();
  const user = await getAuthenticatedUser();
  const url = new URL(req.url);
  const targetId = url.searchParams.get('natureTargetId') || 'nature-omkoi';

  const natureTargets = db.listNatureTargets();
  const natureDays = db.listNatureCalendarDays(targetId);

  return NextResponse.json({
    user,
    variants: db.listProductVariants(),
    retailers: db.listRetailers(),
    coverage: db.getCoverageSummary(),
    listings: db.listListings(),
    intents: user ? db.listPurchaseIntents() : [],
    cartActions: user ? db.listCartActions() : [],
    natureTargets,
    natureDays,
    naturePlans: user ? db.listNaturePlans() : [],
    notifications: db.listNotifications(40),
    jobs: db.listMonitorJobs(),
    auditLogs: user ? db.listAuditLogs(30) : [],
    settings: user ? db.getAllSettings() : { ai_provider: db.getSetting('ai_provider') ?? 'none' },
  });
}
