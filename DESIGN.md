# DESIGN.md — RESERVE Design System

## Design Philosophy
RESERVE feels like native commercial desktop productivity software—modeled on **Apple Finder**, **Activity Monitor**, **Reminders**, **Calendar**, **System Settings**, and **Spotlight**—never an AI-generated SaaS dashboard or marketing site.

## Visual Tokens
- **Surface Hierarchy (Light)**: Window `#F5F5F7`, Sidebar `#ECEEF1`, Content `#FFFFFF`, Hairline `#D2D2D7` / `rgba(0,0,0,0.08)`, Text Primary `#1D1D1F`, Text Secondary `#6E6E73`, Accent `#007AFF`.
- **Surface Hierarchy (Dark)**: Window `#161618`, Sidebar `#1D1D20`, Content `#232326`, Hairline `rgba(255,255,255,0.10)`, Text Primary `#F5F5F7`, Text Secondary `#98989D`, Accent `#0A84FF`.
- **Semantic Status Colors**: In-Stock / Open `#248A3D` (Dark `#30D158`), Low / Preorder / Pending `#B25000` (Dark `#FF9F0A`), Out-of-Stock / Full / Blocked `#C93400` (Dark `#FF453A`), Neutral / Unsupported `#6E6E73` (Dark `#8E8E93`).
- **Typography**: `"SF Pro Text", "Noto Sans Thai", "IBM Plex Sans Thai", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`; monospace `"SF Mono", "JetBrains Mono", ui-monospace, monospace`. Always set `font-variant-numeric: tabular-nums` on prices, quotas, timestamps, and latency columns.
- **Radii & Elevation**: Functional radii only (`4px` badges/inputs, `6px` buttons/rows, `8px` panels, `10px` sheets/modals). Use subtle `1px` hairlines instead of heavy drop shadows or glowing gradients.

## Layout & Interaction Rules
- **3-Pane Adaptive Split View**:
  1. Left Source List Sidebar (`220px`, collapsible on tablet, bottom/sheet nav on mobile)
  2. Primary Compact Table / Calendar Grid (`1fr`, sortable rows, keyboard arrow selection)
  3. Optional Right Inspector (`320px`, contextual actions & snapshot history; drawer on narrow screens)
- **Spotlight (`Cmd/Ctrl+K`)**: Instant filter & jump across products, retailers, intents, and nature dates.
- **Hard Anti-Patterns**: Zero hero banners, zero decorative gradients, zero gratuitous charts, zero excessive card grids, zero rounded-pill clutter.
