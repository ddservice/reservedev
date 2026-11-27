'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Command, Search, X } from 'lucide-react';
import type { InspectorSelection, NavSection, ReserveAppState } from './types';
import { formatThb } from './types';

interface SpotlightItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  action: () => void;
}

export function SpotlightDialog({
  open,
  onClose,
  state,
  onNavigate,
  onSelectInspector,
  onToggleTheme,
}: {
  open: boolean;
  onClose: () => void;
  state: ReserveAppState;
  onNavigate: (section: NavSection) => void;
  onSelectInspector: (selection: InspectorSelection) => void;
  onToggleTheme: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 10);
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const items = useMemo<SpotlightItem[]>(() => {
    const all: SpotlightItem[] = [
      {
        id: 'nav-activity',
        group: 'Navigation',
        title: 'Activity Monitor',
        subtitle: 'Live scheduler jobs, latencies, and operational log',
        action: () => onNavigate('activity'),
      },
      {
        id: 'nav-products',
        group: 'Navigation',
        title: 'Stock & Products (PS5 Thailand)',
        subtitle: 'Monitored variants, console/bundle/accessory filter',
        action: () => onNavigate('products'),
      },
      {
        id: 'nav-retailers',
        group: 'Navigation',
        title: 'Retailer Coverage Matrix',
        subtitle: 'Discovered, verified, monitored, and unsupported Thailand retailers',
        action: () => onNavigate('retailers'),
      },
      {
        id: 'nav-nature',
        group: 'Navigation',
        title: 'Omkoi Wildlife Sanctuary Calendar',
        subtitle: 'Doi Mon Chong seasonal dates, quotas, and pre-flight planner',
        action: () => onNavigate('nature'),
      },
      {
        id: 'nav-cart',
        group: 'Navigation',
        title: 'Assisted Cart & Safety Gates',
        subtitle: 'Purchase intents, active target lock, manual checkout handoff',
        action: () => onNavigate('cart'),
      },
      {
        id: 'action-theme',
        group: 'Commands',
        title: 'Toggle Light / Dark Appearance',
        subtitle: 'Switch interface color scheme',
        action: onToggleTheme,
      },
    ];

    for (const listing of state.listings) {
      all.push({
        id: `lst-${listing.id}`,
        group: 'Listings',
        title: listing.title,
        subtitle: `${listing.category} · ${listing.currentStatus} · ${formatThb(listing.currentPriceThb)}`,
        action: () => {
          onNavigate('products');
          onSelectInspector({ kind: 'listing', listing });
        },
      });
    }

    for (const retailer of state.retailers) {
      all.push({
        id: `ret-${retailer.id}`,
        group: 'Retailers',
        title: retailer.name,
        subtitle: `${retailer.domain} · ${retailer.status}`,
        action: () => {
          onNavigate('retailers');
          onSelectInspector({ kind: 'retailer', retailer });
        },
      });
    }

    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 12);
    return all
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q),
      )
      .slice(0, 14);
  }, [query, state, onNavigate, onSelectInspector, onToggleTheme]);

  return (
    <dialog
      ref={dialogRef}
      aria-label="Spotlight Search"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[min(600px,92vw)] rounded-[10px] border p-0 shadow-2xl backdrop:bg-black/35"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-strong)',
        color: 'var(--text-primary)',
      }}
    >
      <div
        className="flex items-center gap-2.5 border-b px-3.5 py-2.5"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-secondary)' }} />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Spotlight Search — products, retailers, Omkoi, commands…"
          className="w-full bg-transparent text-[13px] outline-none"
          style={{ color: 'var(--text-primary)' }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && items[0]) {
              items[0].action();
              onClose();
            }
          }}
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Spotlight"
          className="rounded-[4px] p-1 hover:opacity-80"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="max-h-[360px] overflow-y-auto p-1.5">
        {items.length === 0 ? (
          <div className="px-3 py-8 text-center text-[12px]" style={{ color: 'var(--text-secondary)' }}>
            No matching items for &ldquo;{query}&rdquo;
          </div>
        ) : (
          items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                item.action();
                onClose();
              }}
              className="flex w-full items-center justify-between rounded-[6px] px-2.5 py-2 text-left transition-colors hover:bg-[var(--bg-hover)]"
            >
              <div className="min-w-0 pr-3">
                <div className="truncate text-[13px] font-medium">{item.title}</div>
                <div className="truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {item.subtitle}
                </div>
              </div>
              <span
                className="shrink-0 rounded-[4px] px-1.5 py-0.5 text-[10px] font-medium"
                style={{ backgroundColor: 'var(--bg-sidebar)', color: 'var(--text-secondary)' }}
              >
                {item.group}
              </span>
            </button>
          ))
        )}
      </div>

      <div
        className="flex items-center justify-between border-t px-3.5 py-1.5 text-[11px]"
        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-tertiary)' }}
      >
        <span className="inline-flex items-center gap-1">
          <Command className="h-3 w-3" /> K to toggle
        </span>
        <span>Enter to open first match · Esc to dismiss</span>
      </div>
    </dialog>
  );
}
