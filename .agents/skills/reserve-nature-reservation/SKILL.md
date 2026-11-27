---
name: reserve-nature-reservation
description: Implements read-only calendar inspection, quota and opening-schedule detection, preferred and fallback date matching, and human-verified pre-flight reservation preparation for nature sanctuaries such as Omkoi. Use when working on nature reservation adapters or calendars.
---

# RESERVE Nature Reservation Workflow

## Omkoi Wildlife Sanctuary Rules (`wildlifesanctuaryfca16.com/omkoi/reservation`)
- Multi-step public flow: Agreement -> Registration Instructions + Self-Certification -> Date Selection (`check-qty-people`) -> Participant Details & ID Documents -> Service Selection (`prepayment` / `payment-at-sanc`) -> Confirmation + Google reCAPTCHA.
- Respect published seasonal closures, Wednesday closures, daily visitor quotas (e.g., 230/day where exposed), and registration opening timestamps (e.g., `08:00 น. วันที่ 4 พฤศจิกายน 2569`).

## Safe Automation Boundaries
- Read-only checks inspect public calendar pages/endpoints for open dates, remaining quota, and schedule announcements.
- Support a primary preferred date, ordered alternative dates, and exact participant count.
- **Never create real reservations during testing.** Use fixture/mocked endpoints for contract and E2E tests.
- **Pause for human verification**: Pre-flight preparation may validate participant counts and fill permitted draft fields locally, then must pause and hand control to the human for ID document verification, reCAPTCHA completion, and final submission confirmation.
- Never retry ambiguous reservation submissions automatically.
