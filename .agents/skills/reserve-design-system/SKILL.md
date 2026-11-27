---
name: reserve-design-system
description: Enforces the Apple-inspired RESERVE Design System modeled on Finder, Activity Monitor, Reminders, Calendar, System Settings, and Spotlight. Use when creating or refining frontend views, components, typography, themes, or layouts.
---

# RESERVE Design System

## Core Aesthetic Direction
- Modeled after desktop commercial productivity software: **Apple Finder**, **Activity Monitor**, **Reminders**, **Calendar**, **System Settings**, and **Spotlight** (`Cmd/Ctrl+K`).
- Compact, high-signal operational layout with 3-pane adaptive split views (Navigation Sidebar + Primary List/Calendar + Optional Right Inspector).
- Crisp Thai + Latin typography (`Noto Sans Thai` / `IBM Plex Sans Thai` + system UI sans, `tabular-nums` on all prices, quotas, timestamps, and latencies).
- Support both Light and Dark mode with semantic CSS tokens and WCAG AA contrast (>= 4.5:1).

## Explicit Anti-Patterns (Forbidden)
- No marketing hero banners or landing-page fluff.
- No decorative gradients, glowing shadows, or AI-slop cards.
- No excessive rounded corners (`4px–10px` functional radii only) or badge clutter.
- No decorative charts or unnecessary animations; prefer compact data tables, inspector key-value rows, and subtle status dots.
- Responsive across Desktop, Tablet, and Mobile/PWA with keyboard shortcuts and accessible focus states.
