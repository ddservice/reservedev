# RESERVE Module Contracts & Ownership

| Package / App | Responsibility | Public Entrypoint | Owner Role |
|---|---|---|---|
| `@reserve/contracts` | Zod schemas, domain DTOs, adapter ports | `packages/contracts/src/index.ts` | Lead / Architecture |
| `@reserve/db` | Built-in `node:sqlite` WAL storage, migrations, online backup | `packages/db/src/index.ts` | Backend |
| `@reserve/core` | Auth, security/SSRF, classification, monitor, cart, nature, scheduler | `packages/core/src/index.ts` | Backend / Security |
| `@reserve/adapters-playstation` | PlayStation TH seed discovery, retailer monitor, cart handoff | `packages/adapters-playstation/src/index.ts` | Product Discovery / Adapter |
| `@reserve/adapters-nature` | Omkoi calendar, BE date parser, quota & preflight checklist | `packages/adapters-nature/src/index.ts` | Nature Reservation |
| `@reserve/worker` | Deterministic background polling & Playwright probe | `apps/worker/src/index.ts` | Backend / Browser Automation |
| `@reserve/web` | Next.js 16 PWA, REST API, SSE stream, Apple-inspired UI | `apps/web/src/app/page.tsx` | UX/UI |
