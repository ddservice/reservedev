# Security & Performance Summary

## Security Architecture
- **Authentication**: `scrypt` password hashing with 16-byte random salt and `crypto.timingSafeEqual`; HMAC-SHA256 signed HTTP-only `SameSite=Lax` session cookies with strict 64-hex signature validation.
- **CSRF & Origin Guard**: All mutating API routes verify `Origin` vs `Host` via `verifyOriginForMutation`.
- **SSRF Protection**: `validateSafeHttpUrl` blocks `file:`, `javascript:`, `data:`, embedded credentials, loopback, link-local (`169.254.0.0/16`), and RFC1918/ULA private ranges.
- **Untrusted Web Data**: `sanitizeUntrustedText` strips `<script>`, `<style>`, HTML tags, and control characters prior to persistence or rendering.
- **Payment & Identity Safeguards**: `assertNoSensitivePaymentFields` rejects `cardNumber`, `pan`, `cvv`, `cvc`, `otp`, and `pin`. Assisted cart enforces 1 active target per purchase intent via SQLite partial unique index `idx_cart_one_active_per_intent` and deterministic idempotency keys. Nature reservation workflows pause before ID uploads and Google reCAPTCHA.

## Performance Measurements
- **SQLite Engine**: Node 24 built-in `node:sqlite` in WAL mode (`busy_timeout = 5000`), avoiding external DB roundtrips and native `node-gyp` overhead.
- **Test & Build Timings (Observed on local Windows host)**:
  - Unit, Contract, Integration, and Security Vitest suites: `< 1.5s` combined.
  - Production Next.js 16 Turbopack compile: `~1.1s`.
  - Worker single-cycle (`apps/worker --once`): `< 1s` offline baseline.
