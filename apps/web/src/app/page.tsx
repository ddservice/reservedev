import { ReserveShell } from '@/components/ReserveShell';
import type { ReserveAppState } from '@/components/types';
import { getAuthenticatedUser, getReserveRuntime } from '@/lib/server';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const { db } = await getReserveRuntime();
  const user = await getAuthenticatedUser();

  const initialState: ReserveAppState = {
    user,
    variants: db.listProductVariants(),
    retailers: db.listRetailers(),
    coverage: db.getCoverageSummary(),
    listings: db.listListings(),
    intents: user ? db.listPurchaseIntents() : [],
    cartActions: user ? db.listCartActions() : [],
    natureTargets: db.listNatureTargets(),
    natureDays: db.listNatureCalendarDays('nature-omkoi'),
    naturePlans: user ? db.listNaturePlans() : [],
    notifications: db.listNotifications(40),
    jobs: db.listMonitorJobs(),
    auditLogs: user ? db.listAuditLogs(30) : [],
    settings: user ? db.getAllSettings() : { ai_provider: db.getSetting('ai_provider') ?? 'none' },
  };

  return <ReserveShell initialState={initialState} />;
}
