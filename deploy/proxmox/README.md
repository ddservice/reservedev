# Self-Hosted Proxmox LXC / VM Deployment Guide

RESERVE runs locally with zero Google Cloud or Firebase dependencies.

## Option 1: Docker Compose inside Proxmox VM / LXC (with nesting enabled)
1. Provision an Ubuntu 24.04 or Debian 12 LXC/VM (2 vCPU, 2 GB RAM, 16 GB disk).
2. Install Docker Engine + Compose v2.
3. Clone this repository and set secrets in `.env`:
   ```bash
   RESERVE_SESSION_SECRET=$(openssl rand -hex 32)
   RESERVE_ADMIN_USER=admin
   RESERVE_ADMIN_PASSWORD=<strong-password>
   RESERVE_LIVE_NETWORK=true
   ```
4. Start services:
   ```bash
   docker compose up -d --build
   ```

## Option 2: Native Node.js 24 Systemd Services inside Proxmox LXC
1. Install Node.js 24 LTS (`node -v` >= 24.0.0) for built-in `node:sqlite`.
2. Run `npm ci && npm run build`.
3. Run `reserve-web` (`node apps/web/.next/standalone/apps/web/server.js`) and `reserve-worker` (`node apps/worker/dist/index.js`) behind Caddy or Nginx TLS reverse proxy.

## Backup & Restore
- Atomic online backup: `npm run backup` (writes timestamped snapshot to `data/backups/`).
- Restore from snapshot: `npm run restore -- data/backups/<snapshot>.db`.
