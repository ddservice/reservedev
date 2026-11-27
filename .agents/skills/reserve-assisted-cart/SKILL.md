---
name: reserve-assisted-cart
description: Orchestrates explicitly authorized assisted add-to-cart workflows with one active cart target per purchase intent, duplicate action locks, and mandatory human confirmation before payment. Use when working on purchase intents, cart actions, or checkout safeguards.
---

# RESERVE Assisted Cart & Transaction Safeguards

## Non-Negotiable Safety Rules
1. **Single Active Target**: Enforce at most one active cart target per purchase intent by default. Switching targets requires cancelling or releasing the prior lock first.
2. **Duplicate Prevention**: Every cart attempt requires a deterministic idempotency key (`intentId + listingId + bucket`) and a database-level lock preventing concurrent or repeated add-to-cart actions.
3. **Explicit User Authorization**: Assisted cart runs only for purchase intents with explicit `assisted_cart_enabled = true`.
4. **Human Confirmation Gate**: Stop strictly before payment submission or binding checkout confirmation. Present a clear review summary (retailer, exact variant, price, URL) and require explicit user confirmation.
5. **No Ambiguous Retries**: Never automatically retry an ambiguous cart or checkout submission whose server outcome is unknown.
6. **Zero Sensitive Payment Storage**: Never store full card numbers (PAN), CVV/CVC, or OTP codes anywhere in SQLite, logs, or artifacts.
