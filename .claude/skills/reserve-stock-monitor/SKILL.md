---
name: reserve-stock-monitor
description: Executes deterministic stock and price checks, detects restock transitions, enforces per-domain rate limits, and dispatches immediate notifications. Use when implementing or debugging monitoring jobs, adapters, or restock alerts.
---

# RESERVE Stock Monitoring & Restock Detection

## Monitoring Rules
- Respect `robots.txt`, site terms, HTTP status codes (`429`, `503`), and per-domain minimum polling intervals with jitter.
- Never bypass CAPTCHA, Turnstile, Cloudflare challenges, or login walls. If a challenge appears, transition the check outcome to `blocked_anti_bot` or `unsupported` and notify the user cleanly.
- Production monitoring must use deterministic HTTP parsers or deterministic Playwright scripts — never depend on external AI or interactive IDE browser agents at runtime.

## Restock Detection State Machine
- Persist every check snapshot (`in_stock`, `low_stock`, `out_of_stock`, `preorder`, `unknown`, `blocked`) with price (THB) and response latency.
- Emit a `restock` event only on verified state transitions (`out_of_stock` / `unknown` -> `in_stock` / `preorder`) or significant price drops when configured.
- Deduplicate consecutive identical alerts within a configurable cooldown window so notifications stay high-signal.
