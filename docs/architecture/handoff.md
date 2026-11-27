# Independent Reviewer & Agent Handoff Guide

This repository is structured for independent code review and continuation by Claude Code, OpenAI Codex CLI, OpenCode, or Google Antigravity without needing the original authoring transcript.

## Entrypoints by Agent Tool
- **Codex / OpenCode**: Start at `AGENTS.md` and `SKILLS.md`; skills are synced in `.codex/skills/`, `.opencode/skills/`, and `.agents/skills/`.
- **Claude Code**: Start at `CLAUDE.md` and `.claude/skills/`.
- **Architecture & Decisions**: `docs/architecture/overview.md`, `docs/architecture/module-contracts.md`, and `docs/architecture/adr/`.

## Known Limitations & Honest Coverage Boundaries
1. **Thailand Retailer Coverage**: Seeded directly from `https://www.playstation.com/th-th/ps5/buy-now/` (13 official partners). Five direct storefront domains are actively monitored (`store.sony.co.th`, `powerbuy.co.th`, `bnn.in.th`, `monline.com`, `dotlife.store`), one is verified (`ais.th`), one is discovered shortlink (`s.lazada.co.th`), and six specialty shops link to Facebook Pages (`unsupported` due to login/anti-bot walls). Complete nationwide coverage is never claimed.
2. **Omkoi Wildlife Sanctuary**: Live step-3 daily remaining quota (`omkoi/reservation/check-qty-people`) is only active once the sanctuary registration window is open and queried via POST; pre-opening or closed-window inspections report published seasonal bounds (`2026-11-12` to `2027-02-14`), Wednesday closures, and `230/day` limit, and always halt before Thai ID image upload and Google reCAPTCHA.
3. **Environment Notes**: Docker Engine was not installed on the authoring Windows host, so `Dockerfile` and `docker-compose.yml` are verified by configuration review and Next.js build verification rather than a live `docker build` run on this machine.
4. **Antigravity Browser Tooling**: Chrome remote debugging (`DevToolsActivePort`) was not active on the host, so live target inspection was performed via Node HTTP/chunk analysis and UI visual/E2E/a11y/responsive verification is executed with headless Playwright Chromium emulation (not physical iOS/Android hardware).
