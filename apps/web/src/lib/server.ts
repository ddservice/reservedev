import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { AuthUser } from '@reserve/contracts';
import { ReserveDatabase } from '@reserve/db';
import {
  ReserveRuntime,
  verifyOriginForMutation,
} from '@reserve/core';
import {
  PlayStationThailandDiscoveryAdapter,
  ThailandCartAssistAdapter,
  ThailandRetailerMonitorAdapter,
} from '@reserve/adapters-playstation';
import {
  OMKOI_DEFAULT_TARGET,
  OmkoiNatureReservationAdapter,
} from '@reserve/adapters-nature';

export const SESSION_COOKIE_NAME = 'reserve_session';

interface GlobalReserveState {
  db?: ReserveDatabase;
  runtime?: ReserveRuntime;
  bootstrapPromise?: Promise<void>;
}

const globalState = globalThis as unknown as GlobalReserveState;

export async function getReserveRuntime(): Promise<{ db: ReserveDatabase; runtime: ReserveRuntime }> {
  if (!globalState.db || !globalState.runtime) {
    const db = new ReserveDatabase();
    const runtime = new ReserveRuntime({
      db,
      discoveryAdapter: new PlayStationThailandDiscoveryAdapter(),
      monitorAdapters: [new ThailandRetailerMonitorAdapter()],
      cartAdapters: [new ThailandCartAssistAdapter()],
      natureAdapter: new OmkoiNatureReservationAdapter(),
      defaultNatureTarget: OMKOI_DEFAULT_TARGET,
    });
    globalState.db = db;
    globalState.runtime = runtime;
    globalState.bootstrapPromise = runtime.bootstrap(process.env.RESERVE_LIVE_NETWORK === 'true');
  }
  await globalState.bootstrapPromise;
  return { db: globalState.db, runtime: globalState.runtime };
}

export async function getAuthenticatedUser(): Promise<AuthUser | null> {
  const { runtime } = await getReserveRuntime();
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return runtime.auth.authenticateToken(token);
}

export async function requireOperator(req: Request): Promise<
  | { ok: true; user: AuthUser; db: ReserveDatabase; runtime: ReserveRuntime }
  | { ok: false; response: NextResponse }
> {
  if (!verifyOriginForMutation(req.headers.get('origin'), req.headers.get('host'))) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Cross-origin mutation blocked' }, { status: 403 }),
    };
  }
  const { db, runtime } = await getReserveRuntime();
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const user = runtime.auth.authenticateToken(token);
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    };
  }
  return { ok: true, user, db, runtime };
}
