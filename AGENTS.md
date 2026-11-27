# AGENTS.md — RESERVE Engineering & Agent Guide

RESERVE is a self-hosted operational console for Thailand product discovery, stock monitoring, authorized assisted cart preparation, and nature sanctuary reservation monitoring.

## Agent Roster & Module Ownership
To avoid overlapping edits, each specialized role owns specific modules:
- **Lead / Architecture Agent**: `packages/contracts`, `docs/architecture/`, cross-package integration reviews.
- **Backend Agent**: `packages/db`, `packages/core`, `apps/worker`.
- **Product Discovery Agent**: `packages/core/src/discovery`, `packages/adapters-playstation/src/discovery.ts`.
- **Website Adapter Agent**: `packages/adapters-playstation/src/retailers/`.
- **Browser Automation Agent**: `apps/worker/src/browser/`, `tests/e2e/`.
- **Nature Reservation Agent**: `packages/adapters-nature/`, `packages/core/src/nature/`.
- **UX/UI Agent**: `apps/web/src/`, `DESIGN.md`.
- **Security Agent**: `packages/core/src/auth/`, `packages/core/src/security/`, `tests/security/`.
- **QA & Performance Agent**: `tests/`, `scripts/bench-*.mjs`.
- **Documentation & Skills Agent**: `skills/`, `SKILLS.md`, `AGENTS.md`, `CLAUDE.md`, `PROJECT_STATUS.md`.

## Progressive Skill Loading
Do not load every skill into context. Load only the skills mapped to your role in [SKILLS.md](SKILLS.md) from `.agents/skills/` (or `.codex/skills/`, `.opencode/skills/`).

## Parallel Worktree Protocol
When running concurrent feature streams, isolate each stream in its own git worktree:
```bash
git worktree add .worktrees/<stream-name> -b feat/<stream-name>
```
Merge back into `main` only after `npm run lint`, `npm run typecheck`, `npm run build`, and relevant test suites pass.

## Essential Commands
- Sync & validate skills: `npm run skills:sync && npm run skills:validate`
- Build all workspaces: `npm run build`
- Lint & typecheck: `npm run lint && npm run typecheck`
- Tests: `npm run test:unit`, `npm run test:integration`, `npm run test:contracts`, `npm run test:security`
- Browser tests: `npm run test:e2e`, `npm run test:a11y`, `npm run test:responsive`
- Backup & restore: `npm run backup`, `npm run restore`

## Hard Safety Rules
- Never store complete payment card numbers, CVV, or OTP codes.
- Never bypass CAPTCHA, Turnstile, anti-bot gates, or human verification.
- Never create real reservations or submit binding purchases in automated tests or without explicit user confirmation.
- Keep Google Cloud, Firebase, and runtime AI strictly optional (`AI_PROVIDER=none` default).
