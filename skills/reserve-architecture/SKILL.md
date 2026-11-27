---
name: reserve-architecture
description: Governs RESERVE monorepo boundaries, module ownership, Architecture Decision Records, and contract-first integration. Use when creating packages, reviewing module dependencies, or documenting architectural decisions.
---

# RESERVE Architecture & Module Contracts

## Monorepo Layout
- `packages/contracts`: Shared Zod schemas, domain DTOs, and adapter interfaces. Zero runtime dependencies beyond `zod`.
- `packages/db`: Node 24 `node:sqlite` database engine, schema migrations, and repository queries.
- `packages/core`: Domain services (product matching, retailer classification, monitoring scheduler, assisted cart orchestrator, nature reservation engine, auth, notifications, backup/restore).
- `packages/adapters-playstation`: PlayStation Thailand seed discovery, variant normalization, and retailer monitoring adapters.
- `packages/adapters-nature`: Omkoi Wildlife Sanctuary and generic nature reservation adapters.
- `apps/web`: Next.js App Router PWA implementing the Apple-inspired RESERVE UI and API routes.
- `apps/worker`: Standalone deterministic scheduler and Playwright runtime runner.

## Dependency Rules
1. `contracts` depends on nothing in the workspace.
2. `db` depends only on `contracts`.
3. `core` depends only on `contracts` and `db` — never import `playwright` or site-specific adapters directly inside `core`.
4. `adapters-*` depend on `contracts` and `core` utilities.
5. `apps/*` compose `contracts`, `db`, `core`, and `adapters-*`.

## Parallel Work & Ownership
- Use isolated `git worktree` checkouts for parallel module streams when multiple agents edit concurrently.
- Never modify `packages/contracts` without updating contract tests in `tests/contracts/`.
- Record major architectural choices as numbered ADRs under `docs/architecture/adr/`.
