import crypto from 'node:crypto';
import type { AuthUser } from '@reserve/contracts';
import type { ReserveDatabase } from '@reserve/db';

const DEFAULT_DEV_SECRET = 'reserve-local-dev-session-secret-change-in-prod';

export function getSessionSecret(): string {
  return process.env.RESERVE_SESSION_SECRET || DEFAULT_DEV_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  const expected = Buffer.from(hexDigest, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function signSessionToken(sessionId: string, secret = getSessionSecret()): string {
  const sig = crypto.createHmac('sha256', secret).update(sessionId).digest('hex');
  return `${sessionId}.${sig}`;
}

export function verifySessionToken(token: string, secret = getSessionSecret()): string | null {
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const sessionId = token.slice(0, dot);
  const providedSig = token.slice(dot + 1);
  if (!/^[0-9a-f]{64}$/i.test(providedSig)) return null;
  const expectedSig = crypto.createHmac('sha256', secret).update(sessionId).digest('hex');
  const a = Buffer.from(providedSig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length === 0 || a.length !== b.length) return null;
  return crypto.timingSafeEqual(a, b) ? sessionId : null;
}

export function verifyOriginForMutation(originHeader: string | null, hostHeader: string | null): boolean {
  if (!originHeader) return true; // Non-browser curl/API calls without Origin header
  if (!hostHeader) return false;
  try {
    const parsed = new URL(originHeader);
    return parsed.host === hostHeader;
  } catch {
    return false;
  }
}

export class AuthService {
  constructor(private readonly db: ReserveDatabase) {}

  ensureDefaultAdmin(): void {
    const username = process.env.RESERVE_ADMIN_USER || 'admin';
    const existing = this.db.getUserByUsername(username);
    if (existing) return;
    const password = process.env.RESERVE_ADMIN_PASSWORD || 'reserve-local-2026';
    this.db.upsertUser({
      id: 'user-owner-1',
      username,
      displayName: 'Local Operator',
      role: 'owner',
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    });
  }

  login(username: string, password: string): { token: string; user: AuthUser } | null {
    const record = this.db.getUserByUsername(username);
    if (!record) return null;
    if (!verifyPassword(password, record.passwordHash)) return null;
    const sessionId = crypto.randomUUID();
    const now = Date.now();
    const expiresAt = new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString();
    this.db.createSession(sessionId, record.id, expiresAt, new Date(now).toISOString());
    const user: AuthUser = {
      id: record.id,
      username: record.username,
      displayName: record.displayName,
      role: record.role,
      createdAt: record.createdAt,
    };
    return { token: signSessionToken(sessionId), user };
  }

  authenticateToken(token: string | undefined): AuthUser | null {
    if (!token) return null;
    const sessionId = verifySessionToken(token);
    if (!sessionId) return null;
    return this.db.getSessionUser(sessionId, new Date().toISOString());
  }

  logout(token: string | undefined): void {
    if (!token) return;
    const sessionId = verifySessionToken(token);
    if (sessionId) this.db.deleteSession(sessionId);
  }
}
