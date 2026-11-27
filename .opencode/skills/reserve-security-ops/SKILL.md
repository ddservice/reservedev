---
name: reserve-security-ops
description: Enforces local authentication, untrusted input sanitization, SSRF protection, secrets hygiene, Docker/Proxmox self-hosting, and SQLite backup/restore verification. Use when working on auth, API routes, webhooks, deployment, or security tests.
---

# RESERVE Security & Self-Hosted Operations

## Security Controls
- **Authentication**: Local scrypt password hashing + signed HTTP-only `SameSite=Lax` session cookies; mutating API routes enforce authenticated session and CSRF origin checks.
- **Untrusted Web Data**: Treat every scraped title, retailer name, URL, and HTML fragment as untrusted. Allow only `http:`/`https:` URLs, strip HTML tags/scripts, and enforce strict Zod schema validation.
- **SSRF Protection**: Webhook/notification URLs and custom target URLs must reject private/loopback/link-local IP ranges unless explicitly allowlisted for local testing.
- **Secrets & Privacy**: Never log credentials, session tokens, ID-card numbers, payment cards, CVV, or OTPs. Keep runtime AI optional (`AI_PROVIDER=none` default) and free of cloud vendor lock-in.

## Self-Hosting & Resilience
- Support standalone Docker Compose (`web` + `worker` + persistent SQLite volume) and Proxmox LXC/VM deployment without Google Cloud or Firebase.
- Maintain and test `scripts/backup-db.mjs` and `scripts/restore-db.mjs` using SQLite online backup/checkpoint semantics.
