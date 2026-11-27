import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyOriginForMutation } from '@reserve/core';
import { getReserveRuntime, SESSION_COOKIE_NAME } from '@/lib/server';

const LoginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(128),
});

export async function POST(req: Request): Promise<NextResponse> {
  if (!verifyOriginForMutation(req.headers.get('origin'), req.headers.get('host'))) {
    return NextResponse.json({ error: 'Cross-origin mutation blocked' }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid credentials payload' }, { status: 400 });
  }

  const { runtime } = await getReserveRuntime();
  const result = runtime.auth.login(parsed.data.username, parsed.data.password);
  if (!result) {
    return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 });
  }

  const res = NextResponse.json({ user: result.user });
  res.cookies.set(SESSION_COOKIE_NAME, result.token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
    secure: process.env.NODE_ENV === 'production' && process.env.RESERVE_COOKIE_SECURE === 'true',
  });
  return res;
}
