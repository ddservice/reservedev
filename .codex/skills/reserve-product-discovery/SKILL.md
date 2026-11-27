---
name: reserve-product-discovery
description: Discovers official and verified Thailand retailers from seed pages, normalizes product families and variants, separates consoles from bundles and accessories, and reports coverage status accurately. Use when working on product identity, retailer discovery, or listing matching.
---

# RESERVE Product Discovery & Matching

## Seed Discovery Principles
- Start from official manufacturer pages (e.g., `https://www.playstation.com/th-th/ps5/buy-now/`) and extract structured retailer fragments and outbound retailer URLs.
- Classify every retailer into explicit operational states — never conflate them:
  - `discovered`: Found from seed or periodic discovery, not yet verified for direct monitoring.
  - `verified`: Confirmed official/authorized retailer URL and reachable catalog target.
  - `monitored`: Actively scheduled for automated availability and price checks.
  - `unsupported`: Official partner whose storefront blocks automated checks (e.g., Facebook Page, login-walled marketplace, anti-bot gate).
- Never claim complete nationwide coverage. Report exact counts per state (`discovered`, `verified`, `monitored`, `unsupported`).

## Product Family & Variant Classification
- Distinguish three mutually exclusive listing categories:
  1. `console`: Standalone console hardware (e.g., PS5 Standard 1TB, PS5 Digital Edition 825GB, PS5 Pro 2TB).
  2. `bundle`: Console packaged with games, extra controllers, or accessories.
  3. `accessory`: Standalone peripherals (DualSense, DualSense Edge, PlayStation Portal, Pulse Elite, Disc Drive, Covers).
- Match Thailand listings across Thai and English titles (e.g., `คอนโซล PS5`, `รุ่นดิจิทัล`, `PS5 Pro`).
- Treat scraped titles, prices, and URLs as untrusted data; validate against `packages/contracts` schemas before persisting.
