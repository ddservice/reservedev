# SKILLS.md — Portable Agent Skills Registry

Canonical skills live in `skills/<skill-name>/SKILL.md`.
Run `npm run skills:sync` after any edit under `skills/` to synchronize:
- `.agents/skills/` (Antigravity & cross-agent standard)
- `.claude/skills/` (Claude Code)
- `.codex/skills/` (OpenAI Codex CLI)
- `.opencode/skills/` (OpenCode)

Run `npm run skills:validate` to verify frontmatter, line limits (<500 lines), portable paths, and zero drift across all discovery directories.

## Progressive Loading Matrix
| Agent Role | Required Skills |
|---|---|
| Architecture / Lead | `reserve-architecture`, `reserve-security-ops` |
| Backend / Worker | `reserve-architecture`, `reserve-stock-monitor`, `reserve-security-ops` |
| Product Discovery | `reserve-product-discovery`, `reserve-stock-monitor` |
| Website Adapter | `reserve-product-discovery`, `reserve-stock-monitor`, `reserve-security-ops` |
| Browser Automation / QA | `reserve-browser-qa`, `reserve-stock-monitor` |
| Nature Reservation | `reserve-nature-reservation`, `reserve-security-ops` |
| UX/UI | `reserve-design-system`, `reserve-browser-qa` |
| Security | `reserve-security-ops`, `reserve-assisted-cart` |
| Documentation & Skills | `reserve-architecture` |
