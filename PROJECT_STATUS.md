# PROJECT_STATUS.md — RESERVE Operational Status

**Date**: 2026-11-27
**Branch**: `main`

## Completed Milestones
- **Milestone 1 (Foundation)**: Modular npm workspaces monorepo (`contracts`, `db`, `core`, `adapters-*`, `worker`, `web`), 8 portable skills synced & validated across `.agents/skills/`, `.claude/skills/`, `.codex/skills/`, and `.opencode/skills/`, Node 24 `node:sqlite` WAL database with migrations and atomic `VACUUM INTO` backup/restore, local scrypt + HMAC session auth, SSRF/HTML sanitization, and scheduler runtime.
- **Milestone 2 (PS5 Thailand Discovery & Monitoring)**: Live seed inspection of `https://www.playstation.com/th-th/ps5/buy-now/` (3 core variants + bundle/accessory classification + 13 official Thailand retailers separated into `monitored`, `verified`, `discovered`, and `unsupported`, without claiming complete nationwide coverage).
- **Milestone 3 (Omkoi Wildlife Sanctuary Adapter)**: Live chunk/HTML analysis of `https://wildlifesanctuaryfca16.com/omkoi/reservation`, Thai BE date conversion (`2569` -> `2026`), seasonal window (`2026-11-12` to `2027-02-14`), Wednesday closures, 230/day quota model, preferred + alternative date matching, participant count, and strict pause before Thai ID image upload & Google reCAPTCHA.
- **Milestone 4 (Apple-inspired Adaptive UX/UI)**: Finder 3-pane split view, Activity Monitor job table, Omkoi Calendar month grid, Spotlight (`Cmd/Ctrl+K`), Inspector drawer/panel, Light & Dark modes, PWA manifest + service worker, real-time SSE updates, Thai + English rendering.
- **Milestone 5 (Assisted Cart & Safety Gates)**: Purchase intents, single active cart target lock (`idx_cart_one_active_per_intent`), deterministic idempotency keys, rejection of PAN/CVV/OTP fields, and explicit manual confirmation handoff before payment.
- **Milestone 6 (Security, Performance, A11y, Deployment)**: WCAG AA Light & Dark verification via `@axe-core/playwright`, responsive Tablet (`820x1180`) & Mobile (`390x844`) verification, `Dockerfile` (multi-stage web + worker), `docker-compose.yml`, Proxmox guide, backup/restore scripts.
- **Milestone 7 (Independent Review Preparation)**: ADRs (`docs/architecture/adr/`), module contracts, handoff guide, security/performance notes, and clean Git history with merged isolated feature worktrees.

## Milestone 8 (P0 Production Readiness, 2026-11-29)
- **Per-variant stock detection**: monitoring no longer reads page-wide "add to cart" text on category pages. Sony Store uses its Shopify `/products.json` feed, Dotlife uses Magento GraphQL, other storefronts use schema.org `ItemList` -> `Product` offers. Unlisted variants report `out_of_stock`, client-rendered pages report `unknown`, Cloudflare challenges report `blocked_anti_bot` (never bypassed). Every monitored retailer now gets one listing per console variant.
- **Alert webhooks delivered**: `webhook_url` now actually sends Discord, Slack, Telegram (`sendMessage?chat_id=`), ntfy or generic JSON, with SSRF checks, one retry, the last result in `webhook_last_result`, and a Settings "Send Test" button.
- **Cross-process real-time updates**: events are persisted to the SQLite `domain_events` outbox, and `/api/events` SSE polls it, so worker-detected changes reach the browser.
- **Live Omkoi quota**: read-only `GET /api/omkoi/reservation/check-qty-people?start_date=` (`qty_reserve` = remaining seats) for open future days. Plans match only on real seats (unknown quota is never a match) and are evaluated across all stored months. The worker polls the current month plus the months of every plan date.
- **Live by default in deployment**: `docker-compose.yml` defaults `RESERVE_LIVE_NETWORK=true`, the worker warns loudly in offline mode, and `.env.example` documents every variable.
- Live check (2026-11-29): Sony Store and BNN were read per variant (no standalone PS5 consoles listed), Power Buy and Dotlife returned Cloudflare 403 to Node, M Online and AIS are client-rendered (`unknown`), and Omkoi December quota was read correctly (e.g. 12-01: 140 left, 12-03: 1 left).

## Verified Commands & Outcomes (Latest Run)
- `npm run skills:sync && npm run skills:validate`: **Passed** (8 canonical skills across 4 discovery roots).
- `npm run lint`: **Passed** (0 errors, 0 warnings).
- `npm run typecheck`: **Passed** (`tsc --noEmit -p tsconfig.typecheck.json`).
- `npm run build`: **Passed** (all 7 workspaces + Next.js 16.4.6 production build).
- `npx vitest run tests` (unit, contracts, integration, security, outbox/webhook): **Passed** (29/29 tests, 2026-11-29).
- `npm run test:unit`: **Passed** (4/4 tests).
- `npm run test:contracts`: **Passed** (4/4 tests).
- `npm run test:integration`: **Passed** (1/1 test).
- `npm run test:security`: **Passed** (4/4 tests).
- `npm run test:e2e`, `npm run test:a11y`, `npm run test:responsive`: **Passed** (3/3 Playwright suites in 5.3s; zero Axe violations in Light & Dark modes; zero console errors; zero horizontal overflow on Tablet/Mobile emulation).
- `npm run backup` & `npm run restore`: **Passed** (verified SQLite `VACUUM INTO` snapshot & integrity-checked restore).
- `node apps/worker/dist/index.js --once`: **Passed** (`checked=10, restocks=0, natureMatches=0`).

## Limitations & Environment Notes
- **Retailers needing a browser adapter**: Power Buy and Dotlife sit behind Cloudflare challenges for non-browser clients, and M Online and AIS render products client-side. They are reported as `blocked_anti_bot` or `unknown` until a Playwright-based adapter (in the user's own session) is added.
- **Demo seed data**: first bootstrap still creates a sample PS5 Pro purchase intent and an Omkoi plan for 2026-12-05; replace them with real plans.
- **Docker Build**: `docker` CLI is not installed on the current Windows host, so `Dockerfile` and `docker-compose.yml` were not executed via `docker build` here.
- **Antigravity Chrome DevTools MCP**: Chrome remote debugging (`DevToolsActivePort`) was unavailable on the host; live public site analysis used direct HTTP/JS inspection and UI/a11y/responsive verification used headless Playwright Chromium emulation (not physical mobile hardware).
- **Live Storefront Coverage**: 6 official PlayStation Thailand specialty shops link to Facebook Pages (`unsupported` for automated monitoring); live Step 3 Omkoi daily quota (`check-qty-people`) requires active seasonal opening window and user-driven Step 6 reCAPTCHA/ID verification.
