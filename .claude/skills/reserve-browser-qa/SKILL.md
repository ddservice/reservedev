---
name: reserve-browser-qa
description: Guides browser inspection, visual screenshot verification across viewports and themes, accessibility auditing, and deterministic Playwright testing. Use when writing E2E/a11y/responsive tests or performing visual UI verification.
---

# RESERVE Browser Automation & Visual Verification

## Runtime vs QA Separation
- **Production runtime (`apps/worker`)**: Deterministic Playwright or HTTP adapters only. Never depend on Antigravity/Gemini browser agents in production.
- **Verification & Inspection**: Use Playwright (`@playwright/test` + `@axe-core/playwright`) and/or Antigravity Browser Agent to inspect live rendered DOM, console errors, network traffic, selectors, and visual screenshots.

## Mandatory Visual Verification Matrix
Capture and inspect actual rendered screenshots before declaring UI work complete:
- Desktop (`1440x900`), Tablet (`820x1180`), Mobile (`390x844`)
- Light mode and Dark mode
- Views: Monitoring List, Product Details / Inspector, Nature Reservation Calendar, Assisted Cart, Settings, Loading State, Error State
- Verify Thai text rendering, `tabular-nums` alignment, zero horizontal overflow, and keyboard navigation.
- Report browser emulation accurately; never claim physical hardware device testing if only Chromium emulation ran.
