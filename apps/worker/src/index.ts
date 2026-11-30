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

  if (!allowLiveNetwork) {
    console.warn(
      '[RESERVE Worker] OFFLINE MODE: RESERVE_LIVE_NETWORK is not "true", so no retailer or sanctuary ' +
        'requests are sent and no real restock/quota changes can be detected.',
    );
  }

  const ctx = {
    userAgent: 'RESERVE-Worker/0.1 (+self-hosted)',
    timeoutMs: 10000,
    allowLiveNetwork,
  };

  const runCycle = async () => {
    const stock = await runtime.runStockMonitorCycle('worker-scheduler', ctx);
    const months = runtime.getNatureMonthsToPoll();
    let natureMatches = 0;
    for (const month of months) {
      const nature = await runtime.runNaturePollCycle(month, 'worker-scheduler', ctx);
      natureMatches += nature.matchedCount;
    }
    console.info(
      `[RESERVE Worker] cycle complete: checked=${stock.checked}, restocks=${stock.restocks}, ` +
        `natureMonths=${months.join(',')}, natureMatches=${natureMatches}`,
    );
  };

  await runCycle();

  if (runOnce) {
    await runtime.flushNotifications();
    db.close();
    return;
  }

  // Sequential loop: a slow cycle never overlaps the next one.
  let stopping = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const scheduleNext = () => {
    if (stopping) return;
    timer = setTimeout(() => {
      runCycle()
        .catch((err) => console.error('[RESERVE Worker] cycle error:', err))
        .finally(scheduleNext);
    }, pollIntervalMs);
  };
  scheduleNext();

  const shutdown = () => {
    stopping = true;
    if (timer) clearTimeout(timer);
    void runtime.flushNotifications().finally(() => {
      db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[RESERVE Worker] fatal error:', err);
  process.exit(1);
});
