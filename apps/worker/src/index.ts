import { ReserveDatabase } from '@reserve/db';
import { ReserveRuntime } from '@reserve/core';
import {
  PlayStationThailandDiscoveryAdapter,
  ThailandCartAssistAdapter,
  ThailandRetailerMonitorAdapter,
} from '@reserve/adapters-playstation';
import {
  OMKOI_DEFAULT_TARGET,
  OmkoiNatureReservationAdapter,
} from '@reserve/adapters-nature';

const allowLiveNetwork = process.env.RESERVE_LIVE_NETWORK === 'true';
const runOnce = process.argv.includes('--once');
const pollIntervalMs = Number(process.env.RESERVE_POLL_INTERVAL_MS || '120000');

async function main(): Promise<void> {
  const db = new ReserveDatabase();
  const runtime = new ReserveRuntime({
    db,
    discoveryAdapter: new PlayStationThailandDiscoveryAdapter(),
    monitorAdapters: [new ThailandRetailerMonitorAdapter()],
    cartAdapters: [new ThailandCartAssistAdapter()],
    natureAdapter: new OmkoiNatureReservationAdapter(),
    defaultNatureTarget: OMKOI_DEFAULT_TARGET,
  });

  await runtime.bootstrap(allowLiveNetwork);

  const ctx = {
    userAgent: 'RESERVE-Worker/0.1 (+self-hosted)',
    timeoutMs: 10000,
    allowLiveNetwork,
  };

  const runCycle = async () => {
    const stock = await runtime.runStockMonitorCycle('worker-scheduler', ctx);
    const nature = await runtime.runNaturePollCycle('2026-12', 'worker-scheduler', ctx);
    console.info(
      `[RESERVE Worker] cycle complete: checked=${stock.checked}, restocks=${stock.restocks}, natureMatches=${nature.matchedCount}`,
    );
  };

  await runCycle();

  if (runOnce) {
    db.close();
    return;
  }

  const timer = setInterval(() => {
    runCycle().catch((err) => console.error('[RESERVE Worker] cycle error:', err));
  }, pollIntervalMs);

  const shutdown = () => {
    clearInterval(timer);
    db.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[RESERVE Worker] fatal error:', err);
  process.exit(1);
});
