import { describe, expect, it } from 'vitest';
import {
  assertNoSensitivePaymentFields,
  hashPassword,
  sanitizeUntrustedText,
  SecurityPolicyError,
  signSessionToken,
  validateSafeHttpUrl,
  verifyOriginForMutation,
  verifyPassword,
  verifySessionToken,
} from '../../packages/core/src/index.js';

describe('Security Controls', () => {
  it('blocks SSRF private, loopback, and non-HTTP URLs', () => {
    expect(validateSafeHttpUrl('https://store.sony.co.th/collections/playstation')).toContain(
      'https://store.sony.co.th',
    );
    expect(() => validateSafeHttpUrl('http://127.0.0.1:8080/admin')).toThrow(SecurityPolicyError);
    expect(() => validateSafeHttpUrl('http://169.254.169.254/latest/meta-data')).toThrow(
      SecurityPolicyError,
    );
    expect(() => validateSafeHttpUrl('http://10.0.0.5/internal')).toThrow(SecurityPolicyError);
    expect(() => validateSafeHttpUrl('http://localhost:3000')).toThrow(SecurityPolicyError);
    expect(() => validateSafeHttpUrl('javascript:alert(1)')).toThrow(SecurityPolicyError);
  });

  it('sanitizes untrusted scraped HTML and script tags', () => {
    const clean = sanitizeUntrustedText('<script>alert(1)</script><b>PS5\nPro</b>\u0007');
    expect(clean).toBe('PS5 Pro');
  });

  it('rejects sensitive payment fields (PAN, CVV, OTP)', () => {
    expect(() => assertNoSensitivePaymentFields({ cardNumber: '4111111111111111' })).toThrow(
      SecurityPolicyError,
    );
    expect(() => assertNoSensitivePaymentFields({ nested: { cvv: '123' } })).toThrow(
      SecurityPolicyError,
    );
    expect(() => assertNoSensitivePaymentFields({ otp: '991122' })).toThrow(SecurityPolicyError);
    expect(() => assertNoSensitivePaymentFields({ maxPriceThb: 30000 })).not.toThrow();
  });

  it('verifies scrypt password hashing, signed session tokens, and CSRF origins', () => {
    const hash = hashPassword('strong-pass-123');
    expect(verifyPassword('strong-pass-123', hash)).toBe(true);
    expect(verifyPassword('wrong-pass', hash)).toBe(false);

    const token = signSessionToken('sess-abc', 'secret-1');
    expect(verifySessionToken(token, 'secret-1')).toBe('sess-abc');
    expect(verifySessionToken(`${token}x`, 'secret-1')).toBeNull();
    expect(verifySessionToken(token, 'wrong-secret')).toBeNull();

    expect(verifyOriginForMutation('https://reserve.local:3000', 'reserve.local:3000')).toBe(true);
    expect(verifyOriginForMutation('https://evil.example', 'reserve.local:3000')).toBe(false);
  });
});
