'use client';

import type {
  AuditLog,
  AuthUser,
  CartAction,
  CoverageSummary,
  MonitoredListing,
  MonitorJob,
  NatureCalendarDay,
  NatureReservationPlan,
  NatureReservationTarget,
  NotificationEvent,
  ProductVariant,
  PurchaseIntent,
  Retailer,
} from '@reserve/contracts';

export interface ReserveAppState {
  user: AuthUser | null;
  variants: ProductVariant[];
  retailers: Retailer[];
  coverage: CoverageSummary;
  listings: MonitoredListing[];
  intents: PurchaseIntent[];
  cartActions: CartAction[];
  natureTargets: NatureReservationTarget[];
  natureDays: NatureCalendarDay[];
  naturePlans: NatureReservationPlan[];
  notifications: NotificationEvent[];
  jobs: MonitorJob[];
  auditLogs: AuditLog[];
  settings: Record<string, string>;
}

export type NavSection =
  | 'activity'
  | 'products'
  | 'retailers'
  | 'nature'
  | 'cart'
  | 'notifications'
  | 'settings';

export type InspectorSelection =
  | { kind: 'listing'; listing: MonitoredListing }
  | { kind: 'retailer'; retailer: Retailer }
  | { kind: 'nature_day'; day: NatureCalendarDay }
  | { kind: 'cart_action'; action: CartAction }
  | null;

export function formatThb(value: number | null): string {
  if (value === null) return '—';
  return `฿${value.toLocaleString('en-US')}`;
}

export function formatTimeShort(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function statusTone(status: string): { label: string; color: string; bg: string } {
  switch (status) {
    case 'in_stock':
    case 'open':
    case 'ok':
    case 'monitored':
    case 'confirmed_for_manual_checkout':
    case 'open_detected':
      return {
        label: status.replace(/_/g, ' '),
        color: 'var(--status-ok)',
        bg: 'var(--status-ok-bg)',
      };
    case 'low_stock':
    case 'preorder':
    case 'awaiting_user_confirmation':
    case 'paused_human_verification':
    case 'verified':
    case 'queued':
    case 'prepared':
      return {
        label: status.replace(/_/g, ' '),
        color: 'var(--status-warn)',
        bg: 'var(--status-warn-bg)',
      };
    case 'out_of_stock':
    case 'full':
    case 'blocked_anti_bot':
    case 'blocked_gate':
    case 'error':
    case 'failed':
      return {
        label: status.replace(/_/g, ' '),
        color: 'var(--status-err)',
        bg: 'var(--status-err-bg)',
      };
    default:
      return {
        label: status.replace(/_/g, ' '),
        color: 'var(--status-muted)',
        bg: 'var(--status-muted-bg)',
      };
  }
}
