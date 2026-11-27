# PRODUCT.md — RESERVE Specification

## Purpose
RESERVE is a self-hosted operational tool for monitoring real-world product stock in Thailand, preparing authorized assisted add-to-cart workflows with strict human confirmation gates, and monitoring seasonal nature sanctuary reservation quotas.

## Target Users & Deployment
- Personal or small-team self-hosted deployment via Node.js, Docker Compose, or Proxmox LXC/VM.
- Local SQLite persistence (`node:sqlite` WAL mode) with no Google Cloud or Firebase dependency.
- Runtime AI is disabled by default (`AI_PROVIDER=none`) and strictly optional.

## Core Functional Verticals
1. **Product Discovery & Stock Monitoring (First target: PlayStation 5 Thailand)**
   - Seed: `https://www.playstation.com/th-th/ps5/buy-now/`
   - Identifies PS5 console variants (`PS5 Standard 1TB`, `PS5 Digital Edition 825GB`, `PS5 Pro 2TB`) and separates consoles from bundles and accessories.
   - Tracks Thailand retailers in four explicit buckets: `discovered`, `verified`, `monitored`, and `unsupported` without claiming complete nationwide coverage.
2. **Authorized Assisted Cart**
   - Default 1 active cart target per purchase intent.
   - Idempotency locks prevent duplicate add-to-cart actions.
   - Halts before payment and requires explicit human confirmation.
3. **Nature Sanctuary Reservations (First target: Omkoi Wildlife Sanctuary)**
   - Seed: `https://wildlifesanctuaryfca16.com/omkoi/reservation`
   - Monitors registration opening schedules, daily calendar status, Wednesday closures, and exposed quotas.
   - Supports preferred + alternative dates and participant count; prepares permitted steps and pauses for human ID/CAPTCHA verification and final confirmation.
4. **Adaptive Apple-Inspired Desktop/PWA Interface**
   - Desktop, tablet, mobile, light & dark modes, real-time SSE updates, Thai + English UI.
