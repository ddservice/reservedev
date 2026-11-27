'use client';

import { useEffect, useState } from 'react';
import { ExternalLink, ShieldCheck, ShoppingCart, X } from 'lucide-react';
import type { PurchaseIntent, StockSnapshot } from '@reserve/contracts';
import type { InspectorSelection } from './types';
import { formatThb, formatTimeShort } from './types';
import { StatusBadge } from './StatusDot';

export function InspectorPane({
  selection,
  intents,
  signedIn,
  onClose,
  onPrepareCart,
  onConfirmCart,
  onCancelCart,
}: {
  selection: InspectorSelection;
  intents: PurchaseIntent[];
  signedIn: boolean;
  onClose: () => void;
  onPrepareCart: (intentId: string, listingId: string) => Promise<void>;
  onConfirmCart: (cartActionId: string) => Promise<void>;
  onCancelCart: (cartActionId: string) => Promise<void>;
}) {
  const [snapshots, setSnapshots] = useState<StockSnapshot[]>([]);
  const [busy, setBusy] = useState(false);

  const listingId = selection?.kind === 'listing' ? selection.listing.id : null;

  useEffect(() => {
    if (!listingId) {
      setSnapshots([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/listings/${encodeURIComponent(listingId)}/snapshots`)
      .then((r) => r.json())
      .then((data: { snapshots?: StockSnapshot[] }) => {
        if (!cancelled) setSnapshots(data.snapshots ?? []);
      })
      .catch(() => {
        if (!cancelled) setSnapshots([]);
      });
    return () => {
      cancelled = true;
    };
  }, [listingId]);

  if (!selection) {
    return (
      <div className="flex h-full flex-col justify-center p-5 text-center text-[12px]" style={{ color: 'var(--text-secondary)' }}>
        Select a product listing, retailer, Omkoi calendar day, or cart action to inspect details.
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div
        className="flex items-center justify-between border-b px-3.5 py-2.5"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <span className="text-[12px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
          Inspector
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Inspector"
          className="rounded-[4px] p-1 hover:bg-[var(--bg-hover)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {selection.kind === 'listing' && (
        <div className="space-y-4 p-3.5 text-[12px]">
          <div>
            <div className="text-[14px] font-semibold leading-snug">{selection.listing.title}</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <StatusBadge status={selection.listing.currentStatus} />
              <span
                className="rounded-[4px] px-1.5 py-0.5 text-[11px] capitalize"
                style={{ backgroundColor: 'var(--bg-sidebar)', color: 'var(--text-secondary)' }}
              >
                {selection.listing.category}
              </span>
            </div>
          </div>

          <dl className="divide-y rounded-[6px] border" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="flex justify-between px-2.5 py-1.5">
              <dt style={{ color: 'var(--text-secondary)' }}>Price (THB)</dt>
              <dd className="tabular-nums font-semibold">{formatThb(selection.listing.currentPriceThb)}</dd>
            </div>
            <div className="flex justify-between px-2.5 py-1.5">
              <dt style={{ color: 'var(--text-secondary)' }}>Match Confidence</dt>
              <dd className="tabular-nums">{Math.round(selection.listing.matchedConfidence * 100)}%</dd>
            </div>
            <div className="flex justify-between px-2.5 py-1.5">
              <dt style={{ color: 'var(--text-secondary)' }}>Last Checked</dt>
              <dd className="tabular-nums">{formatTimeShort(selection.listing.lastCheckedAt)}</dd>
            </div>
            <div className="flex justify-between px-2.5 py-1.5">
              <dt style={{ color: 'var(--text-secondary)' }}>Latency</dt>
              <dd className="tabular-nums">
                {selection.listing.lastLatencyMs !== null ? `${selection.listing.lastLatencyMs} ms` : '—'}
              </dd>
            </div>
          </dl>

          <div className="flex flex-col gap-2">
            <a
              href={selection.listing.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-[6px] border px-3 py-1.5 font-medium"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--accent)' }}
            >
              Open Retailer Listing <ExternalLink className="h-3.5 w-3.5" />
            </a>

            {signedIn && intents.some((i) => i.status === 'active' && i.assistedCartEnabled) && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const activeIntent = intents.find((i) => i.status === 'active' && i.assistedCartEnabled);
                  if (!activeIntent) return;
                  setBusy(true);
                  try {
                    await onPrepareCart(activeIntent.id, selection.listing.id);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-[6px] px-3 py-1.5 font-medium disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                {busy ? 'Preparing…' : 'Prepare Assisted Cart Target'}
              </button>
            )}
          </div>

          <div>
            <h2 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
              Recent Check Snapshots
            </h2>
            {snapshots.length === 0 ? (
              <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                No check snapshots recorded yet. Run Stock Poll to capture history.
              </p>
            ) : (
              <div className="space-y-1.5">
                {snapshots.slice(0, 6).map((snap) => (
                  <div
                    key={snap.id}
                    className="rounded-[6px] border p-2 text-[11px]"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-window)' }}
                  >
                    <div className="flex items-center justify-between">
                      <StatusBadge status={snap.status} />
                      <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {formatTimeShort(snap.checkedAt)}
                      </span>
                    </div>
                    <div className="mt-1 truncate" style={{ color: 'var(--text-secondary)' }}>
                      {snap.rawEvidence}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {selection.kind === 'retailer' && (
        <div className="space-y-3 p-3.5 text-[12px]">
          <div className="text-[14px] font-semibold">{selection.retailer.name}</div>
          <StatusBadge status={selection.retailer.status} />
          <dl className="divide-y rounded-[6px] border" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="flex justify-between px-2.5 py-1.5">
              <dt style={{ color: 'var(--text-secondary)' }}>Domain</dt>
              <dd className="font-mono-data text-[11px]">{selection.retailer.domain}</dd>
            </div>
            <div className="flex justify-between px-2.5 py-1.5">
              <dt style={{ color: 'var(--text-secondary)' }}>Official Partner</dt>
              <dd>{selection.retailer.officialAuthorized ? 'Yes (Sony TH)' : 'Discovered'}</dd>
            </div>
            <div className="flex justify-between px-2.5 py-1.5">
              <dt style={{ color: 'var(--text-secondary)' }}>Cart Assist</dt>
              <dd>{selection.retailer.supportsCartAssist ? 'Supported' : 'Manual only'}</dd>
            </div>
            <div className="flex justify-between px-2.5 py-1.5">
              <dt style={{ color: 'var(--text-secondary)' }}>Min Interval</dt>
              <dd className="tabular-nums">{selection.retailer.minIntervalSec}s</dd>
            </div>
          </dl>
          {selection.retailer.unsupportedReason && (
            <div
              className="rounded-[6px] border p-2.5 text-[11px]"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
            >
              {selection.retailer.unsupportedReason}
            </div>
          )}
          <a
            href={selection.retailer.storefrontUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-[6px] border px-3 py-1.5 font-medium"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--accent)' }}
          >
            Open Storefront <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      {selection.kind === 'nature_day' && (
        <div className="space-y-3 p-3.5 text-[12px]">
          <div className="tabular-nums text-[15px] font-semibold">{selection.day.date}</div>
          <StatusBadge status={selection.day.status} />
          <p style={{ color: 'var(--text-secondary)' }}>{selection.day.note}</p>
          <dl className="divide-y rounded-[6px] border" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="flex justify-between px-2.5 py-1.5">
              <dt style={{ color: 'var(--text-secondary)' }}>Daily Quota</dt>
              <dd className="tabular-nums">{selection.day.totalQuota ?? '—'}</dd>
            </div>
            <div className="flex justify-between px-2.5 py-1.5">
              <dt style={{ color: 'var(--text-secondary)' }}>Remaining</dt>
              <dd className="tabular-nums">
                {selection.day.remainingQuota !== null ? selection.day.remainingQuota : 'Live Step 3'}
              </dd>
            </div>
          </dl>
        </div>
      )}

      {selection.kind === 'cart_action' && (
        <div className="space-y-3 p-3.5 text-[12px]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" style={{ color: 'var(--status-warn)' }} />
            <span className="text-[14px] font-semibold">Confirmation Gate</span>
          </div>
          <StatusBadge status={selection.action.state} />
          <p style={{ color: 'var(--text-secondary)' }}>{selection.action.note}</p>
          <dl className="divide-y rounded-[6px] border" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="flex justify-between px-2.5 py-1.5">
              <dt style={{ color: 'var(--text-secondary)' }}>Price</dt>
              <dd className="tabular-nums font-semibold">{formatThb(selection.action.priceThb)}</dd>
            </div>
            <div className="flex justify-between px-2.5 py-1.5">
              <dt style={{ color: 'var(--text-secondary)' }}>Idempotency Key</dt>
              <dd className="font-mono-data max-w-[160px] truncate text-[10px]">
                {selection.action.idempotencyKey}
              </dd>
            </div>
          </dl>
          {signedIn && selection.action.state === 'awaiting_user_confirmation' && (
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => onConfirmCart(selection.action.id)}
                className="rounded-[6px] px-3 py-1.5 font-medium"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                Confirm &amp; Open Manual Checkout
              </button>
              <button
                type="button"
                onClick={() => onCancelCart(selection.action.id)}
                className="rounded-[6px] border px-3 py-1.5 font-medium"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--status-err)' }}
              >
                Cancel &amp; Release Target Lock
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
