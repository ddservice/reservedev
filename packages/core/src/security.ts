import net from 'node:net';

const FORBIDDEN_PAYMENT_KEYS = new Set([
  'cardnumber',
  'card_number',
  'pan',
  'cvv',
  'cvc',
  'cvv2',
  'otp',
  'pin',
  'securitycode',
  'security_code',
]);

export class SecurityPolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SecurityPolicyError';
  }
}

/**
 * Strips HTML tags and control characters from untrusted scraped web content.
 */
export function sanitizeUntrustedText(raw: string, maxLength = 300): string {
  const withoutScripts = raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return withoutScripts.slice(0, maxLength);
}

function isPrivateIp(host: string): boolean {
  const stripped = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (stripped === 'localhost' || stripped.endsWith('.local') || stripped.endsWith('.internal')) {
    return true;
  }
  const ipType = net.isIP(stripped);
  if (ipType === 4) {
    const parts = stripped.split('.').map(Number);
    const [a, b] = parts;
    if (a === undefined || b === undefined) return true;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    return false;
  }
  if (ipType === 6) {
    if (stripped === '::1' || stripped === '::') return true;
    if (stripped.startsWith('fc') || stripped.startsWith('fd') || stripped.startsWith('fe80')) return true;
    if (stripped.startsWith('::ffff:')) {
      return isPrivateIp(stripped.slice(7));
    }
  }
  return false;
}

/**
 * Validates external URLs against protocol smuggling and SSRF targets.
 */
export function validateSafeHttpUrl(rawUrl: string, opts?: { allowPrivate?: boolean }): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SecurityPolicyError('Invalid URL format');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new SecurityPolicyError(`Disallowed URL protocol: ${parsed.protocol}`);
  }
  if (parsed.username || parsed.password) {
    throw new SecurityPolicyError('Credentials in URL are prohibited');
  }
  if (!opts?.allowPrivate && isPrivateIp(parsed.hostname)) {
    throw new SecurityPolicyError(`Blocked private or loopback host: ${parsed.hostname}`);
  }
  return parsed.toString();
}

/**
 * Recursively rejects payloads containing sensitive payment card, CVV, or OTP fields.
 */
export function assertNoSensitivePaymentFields(payload: unknown): void {
  if (payload === null || typeof payload !== 'object') return;
  if (Array.isArray(payload)) {
    for (const item of payload) assertNoSensitivePaymentFields(item);
    return;
  }
  for (const [key, value] of Object.entries(payload)) {
    const normalized = key.replace(/[\s-]/g, '').toLowerCase();
    if (FORBIDDEN_PAYMENT_KEYS.has(normalized)) {
      throw new SecurityPolicyError(`Storing sensitive payment field "${key}" is strictly forbidden`);
    }
    assertNoSensitivePaymentFields(value);
  }
}
