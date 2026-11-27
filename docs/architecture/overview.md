# RESERVE Architecture Overview

```
+-----------------------+     +------------------------+
| apps/web (Next.js PWA)|     | apps/worker (Scheduler)|
| UI + REST API + SSE   |     | Poll + Playwright Jobs |
+-----------+-----------+     +-----------+------------+
            |                             |
            +--------------+--------------+
                           |
                    +------v-------+
                    | packages/core|
                    +------+-------+
          +----------------+----------------+
          |                                 |
+---------v----------+         +------------v------------+
| packages/db        |         | packages/adapters-*     |
| node:sqlite (WAL)  |         | - adapters-playstation  |
+---------+----------+         | - adapters-nature       |
          |                    +------------+------------+
          +----------------+----------------+
                           |
                  +--------v---------+
                  |packages/contracts|
                  | Zod DTOs + Ports |
                  +------------------+
```

## Key Architectural Decisions
- [ADR-0001: Modular Monorepo and Built-in SQLite](adr/0001-modular-monorepo-and-sqlite.md)
- [ADR-0002: Safety Gates, Idempotency, and Human Confirmation](adr/0002-safety-gates-and-human-confirmation.md)

## Module Contracts
All inter-package interfaces are defined in `packages/contracts/src/index.ts` and verified by `tests/contracts/`.
