# ADR-0001: Modular Monorepo and Built-in Node 24 SQLite

- **Status**: Accepted
- **Date**: 2026-11-27

## Context
RESERVE must run reliably on Windows development machines, self-hosted Docker containers, and Proxmox LXC/VM environments without requiring Google Cloud, Firebase, or native C++ build toolchains (`node-gyp`).

## Decision
1. Use native npm workspaces (`apps/*`, `packages/*`) with TypeScript project references and strict ESM.
2. Use Node.js 24's built-in `node:sqlite` (`DatabaseSync`) with WAL mode (`PRAGMA journal_mode = WAL;`) and versioned SQL migrations inside `packages/db`.
3. Keep runtime AI optional behind an adapter interface (`AI_PROVIDER=none` default).

## Consequences
- Zero native addon compilation failures across Windows, Linux, and Docker (`node:24-slim`).
- Simple single-file database backup and restore via SQLite checkpoint/copy (`scripts/backup-db.mjs` / `scripts/restore-db.mjs`).
- Clear horizontal scaling path if a remote database adapter is needed later.
