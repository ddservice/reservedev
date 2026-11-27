import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { verifyOriginForMutation } from '@reserve/core';
import { getReserveRuntime, SESSION_COOKIE_NAME } from '@/lib/server';

export async function POST(req: Request): Promise<NextResponse> {
  if (!verifyOriginForMutation(req.headers.get('origin'), req.headers.get('host'))) {
    return NextResponse.json({ error: 'Cross-origin mutation blocked' }, { status: 403 });
  }
  const { runtime } = await getReserveRuntime();
  const cookieStore = await cookies();
  runtime.auth.logout(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
