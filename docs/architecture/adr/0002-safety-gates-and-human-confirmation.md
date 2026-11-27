# ADR-0002: Safety Gates, Idempotency, and Human Confirmation

- **Status**: Accepted
- **Date**: 2026-11-27

## Context
Assisted checkout and nature reservation workflows interact with third-party retailers and government wildlife portals where duplicate requests, CAPTCHAs, or unintended purchases/bookings cause real harm.

## Decision
1. Enforce at most one active cart target per purchase intent by default via transactional state transition and unique constraint.
2. Require deterministic idempotency keys on every cart preparation action; never retry ambiguous outcomes automatically.
3. Prohibit storage of full payment card numbers, CVV, or OTP codes at schema and validation layers.
4. Halt all assisted cart and nature reservation workflows before CAPTCHA solving, ID submission, or final payment/booking confirmation, presenting an explicit human review gate.

## Consequences
- Eliminates accidental duplicate orders and unconfirmed reservations.
- Respects website Terms of Service and anti-bot/human verification gates.
