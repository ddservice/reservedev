'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  CalendarDays,
  Check,
  Database,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Package,
  PanelRight,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  Store,
  Sun,
  X,
} from 'lucide-react';
import type { ProductCategory } from '@reserve/contracts';
import { AuthSheet } from './AuthSheet';
import { InspectorPane } from './InspectorPane';
import { OmkoiCalendarView } from './OmkoiCalendarView';
import { SpotlightDialog } from './SpotlightDialog';
import { StatusBadge } from './StatusDot';
import type { InspectorSelection, NavSection, ReserveAppState } from './types';
import { formatThb, formatTimeShort } from './types';

export function ReserveShell({ initialState }: { initialState: ReserveAppState }) {
  const [state, setState] = useState<ReserveAppState>(initialState);
  const [section, setSection] = useState<NavSection>('products');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProductCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspector, setInspector] = useState<InspectorSelection>(
    initialState.listings[0] ? { kind: 'listing', listing: initialState.listings[0] } : null,
  );
  const [showInspector, setShowInspector] = useState(true);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [sseStatus, setSseStatus] = useState<'connecting' | 'live' | 'offline'>('connecting');
  const [loadingBanner, setLoadingBanner] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Settings form state
  const [pollInterval, setPollInterval] = useState(initialState.settings.poll_interval_sec ?? '120');
  const [webhookUrl, setWebhookUrl] = useState(initialState.settings.webhook_url ?? '');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // New purchase intent state
  const [newIntentVariant, setNewIntentVariant] = useState(
    initialState.variants[0]?.id ?? 'var-ps5-pro-2tb',
  );
  const [newIntentMaxPrice, setNewIntentMaxPrice] = useState('30000');

  const refreshState = useCallback(async () => {
    setLoadingBanner(true);
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const next = (await res.json()) as ReserveAppState;
      setState(next);
      setErrorBanner(null);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to refresh state');
    } finally {
      setLoadingBanner(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedTheme = window.localStorage.getItem('reserve_theme');
    const prefersDark =
      savedTheme === 'dark' ||
      (!savedTheme && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    setDarkMode(prefersDark);
    document.documentElement.classList.toggle('dark', prefersDark);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSpotlightOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const es = new EventSource('/api/events');
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    es.onopen = () => setSseStatus('live');
    es.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data) as { type?: string };
        if (parsed.type && parsed.type !== 'connected' && !refreshTimer) {
          // A worker cycle emits a burst of events; coalesce them into one refresh.
          refreshTimer = setTimeout(() => {
            refreshTimer = null;
            void refreshState();
          }, 500);
        }
      } catch {
        // Ignore malformed SSE payload
      }
    };
    es.onerror = () => setSseStatus('offline');
    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      es.close();
    };
  }, [refreshState]);

  function toggleTheme() {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle('dark', next);
    window.localStorage.setItem('reserve_theme', next ? 'dark' : 'light');
  }

  async function apiPost(url: string, body: unknown): Promise<Record<string, unknown> | null> {
    setErrorBanner(null);
    setStatusMessage(null);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      setErrorBanner(String(data.error ?? `Request failed (${res.status})`));
      if (res.status === 401) setAuthOpen(true);
      return null;
    }
    await refreshState();
    return data;
  }

  const retailersById = useMemo(
    () => new Map(state.retailers.map((r) => [r.id, r])),
    [state.retailers],
  );

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.listings.filter((l) => {
      if (categoryFilter !== 'all' && l.category !== categoryFilter) return false;
      if (!q) return true;
      const retName = retailersById.get(l.retailerId)?.name.toLowerCase() ?? '';
      return l.title.toLowerCase().includes(q) || retName.includes(q);
    });
  }, [state.listings, categoryFilter, searchQuery, retailersById]);

  const unreadNotifications = state.notifications.filter((n) => !n.readAt).length;

  const navItems: Array<{ id: NavSection; label: string; group: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'activity', label: 'Activity Monitor', group: 'Monitor', icon: <Activity className="h-4 w-4" /> },
    { id: 'products', label: 'Stock & Products', group: 'Monitor', icon: <Package className="h-4 w-4" />, badge: state.listings.length },
    { id: 'retailers', label: 'Retailers (TH)', group: 'Monitor', icon: <Store className="h-4 w-4" />, badge: state.coverage.total },
    { id: 'nature', label: 'Omkoi Calendar', group: 'Reservations', icon: <CalendarDays className="h-4 w-4" /> },
    { id: 'cart', label: 'Assisted Cart', group: 'Checkout', icon: <ShoppingCart className="h-4 w-4" />, badge: state.cartActions.filter((a) => a.state === 'awaiting_user_confirmation').length || undefined },
    { id: 'notifications', label: 'Notifications', group: 'System', icon: <Bell className="h-4 w-4" />, badge: unreadNotifications || undefined },
    { id: 'settings', label: 'System Settings', group: 'System', icon: <Settings className="h-4 w-4" /> },
  ];

  const signedIn = Boolean(state.user);

  return (
    <div
      className="flex h-screen flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-window)', color: 'var(--text-primary)' }}
    >
      {/* Top Productivity Toolbar */}
      <header
        className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3"
        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-sidebar)' }}
      >
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="rounded-[6px] p-1.5 hover:bg-[var(--bg-hover)] lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
          <span className="text-[14px] font-semibold tracking-tight">RESERVE</span>
          <span
            className="hidden items-center gap-1.5 rounded-[4px] px-1.5 py-0.5 text-[11px] sm:inline-flex"
            style={{ backgroundColor: 'var(--bg-content)', color: 'var(--text-secondary)' }}
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor:
                  sseStatus === 'live'
                    ? 'var(--status-ok)'
                    : sseStatus === 'connecting'
                      ? 'var(--status-warn)'
                      : 'var(--status-err)',
              }}
            />
            {sseStatus === 'live' ? 'Live SSE' : sseStatus === 'connecting' ? 'Connecting' : 'Offline'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setSpotlightOpen(true)}
          className="flex min-w-0 flex-1 max-w-[340px] items-center justify-between rounded-[6px] border px-2 py-1 text-[12px] hover:bg-[var(--bg-hover)]"
          style={{
            backgroundColor: 'var(--bg-content)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-secondary)',
          }}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Search…</span>
          </span>
          <kbd className="hidden rounded border px-1 text-[10px] sm:inline" style={{ borderColor: 'var(--border-hairline)' }}>
            ⌘K
          </kbd>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="rounded-[6px] border p-1.5 hover:bg-[var(--bg-hover)]"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowInspector((prev) => !prev);
              setMobileInspectorOpen((prev) => !prev);
            }}
            aria-label="Toggle Inspector"
            className="rounded-[6px] border p-1.5 hover:bg-[var(--bg-hover)]"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: showInspector ? 'var(--bg-selected)' : 'transparent',
            }}
          >
            <PanelRight className="h-3.5 w-3.5" />
          </button>

          {signedIn ? (
            <button
              type="button"
              onClick={async () => {
                await apiPost('/api/auth/logout', {});
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-[6px] border px-2 py-1 text-[12px] font-medium hover:bg-[var(--bg-hover)]"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{state.user?.username}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="inline-flex shrink-0 items-center gap-1 rounded-[6px] px-2 py-1 text-[12px] font-medium whitespace-nowrap"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </header>

      {/* Main 3-Pane Finder Workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Source List Sidebar */}
        <aside
          aria-label="Workspace navigation"
          className={`${
            mobileNavOpen ? 'absolute inset-y-0 left-0 z-30 flex shadow-xl' : 'hidden'
          } w-[220px] shrink-0 flex-col justify-between border-r p-2.5 lg:static lg:flex`}
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-sidebar)' }}
        >
          <nav className="space-y-4">
            {['Monitor', 'Reservations', 'Checkout', 'System'].map((group) => (
              <div key={group}>
                <div
                  className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-tertiary)' }}
                >
                  {group}
                </div>
                <div className="space-y-0.5">
                  {navItems
                    .filter((item) => item.group === group)
                    .map((item) => {
                      const active = section === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSection(item.id);
                            setMobileNavOpen(false);
                            setErrorBanner(null);
                            setStatusMessage(null);
                          }}
                          className="flex w-full items-center justify-between rounded-[6px] px-2 py-1.5 text-[13px] font-medium"
                          style={{
                            backgroundColor: active ? 'var(--bg-selected)' : 'transparent',
                            color: active ? 'var(--accent)' : 'var(--text-primary)',
                          }}
                        >
                          <span className="flex items-center gap-2 truncate">
                            {item.icon}
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge !== undefined && (
                            <span
                              className="tabular-nums rounded-[4px] px-1.5 py-0.2 text-[11px]"
                              style={{ backgroundColor: 'var(--bg-content)', color: 'var(--text-secondary)' }}
                            >
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              </div>
            ))}
          </nav>

          <div
            className="rounded-[6px] border p-2 text-[11px]"
            style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
          >
            <div className="font-medium">Runtime Profile</div>
            <div className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              SQLite WAL · AI: {state.settings.ai_provider ?? 'none'}
            </div>
          </div>
        </aside>

        {/* Primary Content Area */}
        <main className="min-w-0 flex-1 overflow-y-auto" style={{ backgroundColor: 'var(--bg-window)' }}>
          {errorBanner && (
            <div
              role="alert"
              className="flex items-center justify-between border-b px-4 py-2 text-[12px]"
              style={{
                backgroundColor: 'var(--status-err-bg)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--status-err)',
              }}
            >
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {errorBanner}
              </span>
              <button type="button" onClick={() => setErrorBanner(null)} aria-label="Dismiss error">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {statusMessage && (
            <div
              className="flex items-center justify-between border-b px-4 py-2 text-[12px]"
              style={{
                backgroundColor: 'var(--status-ok-bg)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--status-ok)',
              }}
            >
              <span className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0" />
                {statusMessage}
              </span>
              <button type="button" onClick={() => setStatusMessage(null)} aria-label="Dismiss notice">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {loadingBanner && (
            <div className="space-y-2 border-b px-4 py-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="skeleton-bar h-3 w-40" />
              <div className="skeleton-bar h-2.5 w-64" />
            </div>
          )}

          {/* VIEW: ACTIVITY MONITOR */}
          {section === 'activity' && (
            <div className="space-y-4 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-[16px] font-semibold">Activity Monitor</h1>
                  <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                    Deterministic scheduler tasks, coverage summary, and recent operational events.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!signedIn}
                    onClick={() => apiPost('/api/jobs/run', { kind: 'stock_poll' })}
                    className="inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium disabled:opacity-50"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Run Stock Poll
                  </button>
                  <button
                    type="button"
                    disabled={!signedIn}
                    onClick={() => apiPost('/api/jobs/run', { kind: 'retailer_discovery' })}
                    className="inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1.5 text-[12px] font-medium disabled:opacity-50"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    Discover Retailers
                  </button>
                </div>
              </div>

              {/* Compact Process Table */}
              <div
                className="overflow-x-auto rounded-[8px] border"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
              >
                <table className="w-full border-collapse text-left text-[12px]">
                  <thead>
                    <tr
                      className="border-b text-[11px] font-semibold"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-sidebar)' }}
                    >
                      <th className="px-3 py-2">Process / Job</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Interval</th>
                      <th className="px-3 py-2">Last Run</th>
                      <th className="px-3 py-2">Duration</th>
                      <th className="px-3 py-2">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                    {state.jobs.map((job) => (
                      <tr key={job.id} className="hover:bg-[var(--bg-hover)]">
                        <td className="px-3 py-2 font-medium">{job.name}</td>
                        <td className="px-3 py-2">
                          <StatusBadge status={job.lastStatus} />
                        </td>
                        <td className="tabular-nums px-3 py-2">{job.intervalSec}s</td>
                        <td className="tabular-nums px-3 py-2">{formatTimeShort(job.lastRunAt)}</td>
                        <td className="tabular-nums px-3 py-2">
                          {job.lastDurationMs !== null ? `${job.lastDurationMs} ms` : '—'}
                        </td>
                        <td className="px-3 py-2" style={{ color: 'var(--text-secondary)' }}>
                          {job.lastSummary}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Coverage & Live Metrics Strip */}
              <div
                className="grid grid-cols-2 divide-x rounded-[8px] border sm:grid-cols-4"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-content)',
                }}
              >
                {[
                  { label: 'Monitored Retailers', val: state.coverage.monitored },
                  { label: 'Verified Official', val: state.coverage.verified },
                  { label: 'Discovered Pending', val: state.coverage.discovered },
                  { label: 'Unsupported / Social', val: state.coverage.unsupported },
                ].map((stat) => (
                  <div key={stat.label} className="px-3.5 py-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {stat.label}
                    </div>
                    <div className="tabular-nums mt-0.5 text-[18px] font-semibold">{stat.val}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* VIEW: STOCK & PRODUCTS */}
          {section === 'products' && (
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-[16px] font-semibold">PS5 Thailand Stock &amp; Listings</h1>
                  <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                    Seeded from playstation.com/th-th/ps5/buy-now/ · Consoles separated from bundles &amp; accessories.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="flex rounded-[6px] border p-0.5"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
                  >
                    {(['all', 'console', 'bundle', 'accessory'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className="rounded-[4px] px-2.5 py-1 text-[11px] font-medium capitalize"
                        style={{
                          backgroundColor: categoryFilter === cat ? 'var(--accent)' : 'transparent',
                          color: categoryFilter === cat ? 'var(--accent-fg)' : 'var(--text-secondary)',
                        }}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter listings…"
                    className="rounded-[6px] border px-2.5 py-1 text-[12px] outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-content)',
                    }}
                  />
                </div>
              </div>

              <div
                className="overflow-x-auto rounded-[8px] border"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
              >
                <table className="w-full border-collapse text-left text-[12px]">
                  <thead>
                    <tr
                      className="border-b text-[11px] font-semibold"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-sidebar)' }}
                    >
                      <th className="px-3 py-2">Product Listing</th>
                      <th className="hidden px-3 py-2 sm:table-cell">Category</th>
                      <th className="hidden px-3 py-2 md:table-cell">Retailer</th>
                      <th className="px-3 py-2">Availability</th>
                      <th className="px-3 py-2 text-right">Price</th>
                      <th className="hidden px-3 py-2 text-right sm:table-cell">Checked</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                    {filteredListings.map((listing) => {
                      const retailer = retailersById.get(listing.retailerId);
                      const selected =
                        inspector?.kind === 'listing' && inspector.listing.id === listing.id;
                      return (
                        <tr
                          key={listing.id}
                          tabIndex={0}
                          onClick={() => {
                            setInspector({ kind: 'listing', listing });
                            setShowInspector(true);
                            setMobileInspectorOpen(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setInspector({ kind: 'listing', listing });
                              setShowInspector(true);
                              setMobileInspectorOpen(true);
                            }
                          }}
                          className="cursor-pointer hover:bg-[var(--bg-hover)]"
                          style={{ backgroundColor: selected ? 'var(--bg-selected)' : 'transparent' }}
                        >
                          <td className="px-3 py-2 font-medium">{listing.title}</td>
                          <td className="hidden px-3 py-2 capitalize sm:table-cell" style={{ color: 'var(--text-secondary)' }}>
                            {listing.category}
                          </td>
                          <td className="hidden px-3 py-2 md:table-cell">{retailer?.name ?? listing.retailerId}</td>
                          <td className="px-3 py-2">
                            <StatusBadge status={listing.currentStatus} />
                          </td>
                          <td className="tabular-nums px-3 py-2 text-right font-medium">
                            {formatThb(listing.currentPriceThb)}
                          </td>
                          <td
                            className="hidden tabular-nums px-3 py-2 text-right sm:table-cell"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {formatTimeShort(listing.lastCheckedAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* VIEW: RETAILERS COVERAGE */}
          {section === 'retailers' && (
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-[16px] font-semibold">Thailand Retailer Coverage</h1>
                  <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                    {state.coverage.note}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!signedIn}
                  onClick={() => apiPost('/api/jobs/run', { kind: 'retailer_discovery' })}
                  className="rounded-[6px] border px-2.5 py-1 text-[12px] font-medium disabled:opacity-50"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  Re-run Seed Discovery
                </button>
              </div>

              <div
                className="overflow-x-auto rounded-[8px] border"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
              >
                <table className="w-full border-collapse text-left text-[12px]">
                  <thead>
                    <tr
                      className="border-b text-[11px] font-semibold"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-sidebar)' }}
                    >
                      <th className="px-3 py-2">Retailer</th>
                      <th className="px-3 py-2">Domain / Handle</th>
                      <th className="px-3 py-2">Bucket</th>
                      <th className="px-3 py-2">Cart Assist</th>
                      <th className="px-3 py-2">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                    {state.retailers.map((r) => {
                      const selected = inspector?.kind === 'retailer' && inspector.retailer.id === r.id;
                      return (
                        <tr
                          key={r.id}
                          onClick={() => {
                            setInspector({ kind: 'retailer', retailer: r });
                            setShowInspector(true);
                          }}
                          className="cursor-pointer hover:bg-[var(--bg-hover)]"
                          style={{ backgroundColor: selected ? 'var(--bg-selected)' : 'transparent' }}
                        >
                          <td className="px-3 py-2 font-medium">{r.name}</td>
                          <td className="font-mono-data px-3 py-2 text-[11px]">{r.domain}</td>
                          <td className="px-3 py-2">
                            <StatusBadge status={r.status} />
                          </td>
                          <td className="px-3 py-2">{r.supportsCartAssist ? 'Enabled' : 'No'}</td>
                          <td className="px-3 py-2 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            {r.unsupportedReason ?? 'Verified PlayStation Thailand partner'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* VIEW: OMKOI NATURE RESERVATION CALENDAR */}
          {section === 'nature' && (
            <OmkoiCalendarView
              target={state.natureTargets[0]}
              days={state.natureDays}
              plans={state.naturePlans}
              signedIn={signedIn}
              onSelectDay={(day) => {
                setInspector({ kind: 'nature_day', day });
                setShowInspector(true);
              }}
              onRefreshMonth={async (monthIso) => {
                await apiPost('/api/nature/refresh', { monthIso });
              }}
              onCreatePlan={async (input) => {
                const res = await apiPost('/api/nature/plans', input);
                if (res) setStatusMessage('Nature reservation watch plan saved and evaluated.');
              }}
            />
          )}

          {/* VIEW: ASSISTED CART & INTENTS */}
          {section === 'cart' && (
            <div className="space-y-4 p-4">
              <div>
                <h1 className="text-[16px] font-semibold">Assisted Cart &amp; Purchase Intents</h1>
                <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  Enforces 1 active cart target per intent, idempotency locks, zero card/CVV/OTP storage, and manual payment confirmation.
                </p>
              </div>

              {!signedIn ? (
                <div
                  className="rounded-[8px] border p-4 text-[12px]"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
                >
                  Sign in as operator to create purchase intents and confirm assisted cart targets.
                </div>
              ) : (
                <>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await apiPost('/api/intents', {
                        productVariantId: newIntentVariant,
                        maxPriceThb: Number(newIntentMaxPrice) || null,
                        assistedCartEnabled: true,
                      });
                      if (res) setStatusMessage('Purchase intent created.');
                    }}
                    className="flex flex-wrap items-end gap-3 rounded-[8px] border p-3"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
                  >
                    <label className="min-w-[220px] flex-1 text-[12px]">
                      <span className="mb-1 block" style={{ color: 'var(--text-secondary)' }}>
                        Product Variant
                      </span>
                      <select
                        value={newIntentVariant}
                        onChange={(e) => setNewIntentVariant(e.target.value)}
                        className="w-full rounded-[6px] border px-2 py-1.5 text-[12px]"
                        style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-window)' }}
                      >
                        {state.variants.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} ({v.category})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="w-[150px] text-[12px]">
                      <span className="mb-1 block" style={{ color: 'var(--text-secondary)' }}>
                        Max Price (THB)
                      </span>
                      <input
                        type="number"
                        value={newIntentMaxPrice}
                        onChange={(e) => setNewIntentMaxPrice(e.target.value)}
                        className="w-full rounded-[6px] border px-2 py-1.5 text-[12px] tabular-nums"
                        style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-window)' }}
                      />
                    </label>
                    <button
                      type="submit"
                      className="rounded-[6px] px-3.5 py-1.5 text-[12px] font-medium"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      New Intent
                    </button>
                  </form>

                  <div
                    className="overflow-x-auto rounded-[8px] border"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
                  >
                    <table className="w-full border-collapse text-left text-[12px]">
                      <thead>
                        <tr
                          className="border-b text-[11px] font-semibold"
                          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-sidebar)' }}
                        >
                          <th className="px-3 py-2">Intent / Cart Action</th>
                          <th className="px-3 py-2">State</th>
                          <th className="px-3 py-2 text-right">Price</th>
                          <th className="px-3 py-2 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                        {state.cartActions.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-3 py-6 text-center" style={{ color: 'var(--text-secondary)' }}>
                              No cart actions queued. Select a listing in Stock &amp; Products and click &ldquo;Prepare Assisted Cart Target&rdquo;.
                            </td>
                          </tr>
                        ) : (
                          state.cartActions.map((a) => (
                            <tr
                              key={a.id}
                              onClick={() => {
                                setInspector({ kind: 'cart_action', action: a });
                                setShowInspector(true);
                              }}
                              className="cursor-pointer hover:bg-[var(--bg-hover)]"
                            >
                              <td className="px-3 py-2">
                                <div className="font-medium">{a.note}</div>
                                <div className="font-mono-data text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                                  {a.idempotencyKey}
                                </div>
                              </td>
                              <td className="px-3 py-2">
                                <StatusBadge status={a.state} />
                              </td>
                              <td className="tabular-nums px-3 py-2 text-right">{formatThb(a.priceThb)}</td>
                              <td className="px-3 py-2 text-right">
                                {a.state === 'awaiting_user_confirmation' && (
                                  <div className="inline-flex gap-1.5">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void apiPost('/api/cart/confirm', {
                                          cartActionId: a.id,
                                          action: 'confirm',
                                        });
                                      }}
                                      className="rounded-[4px] px-2 py-1 text-[11px] font-medium"
                                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void apiPost('/api/cart/confirm', {
                                          cartActionId: a.id,
                                          action: 'cancel',
                                        });
                                      }}
                                      className="rounded-[4px] border px-2 py-1 text-[11px]"
                                      style={{ borderColor: 'var(--border-strong)' }}
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* VIEW: NOTIFICATIONS */}
          {section === 'notifications' && (
            <div className="space-y-3 p-4">
              <h1 className="text-[16px] font-semibold">Notifications &amp; Alerts</h1>
              <div
                className="divide-y rounded-[8px] border"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
              >
                {state.notifications.length === 0 ? (
                  <div className="p-6 text-center text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                    No alerts recorded yet.
                  </div>
                ) : (
                  state.notifications.map((n) => (
                    <div key={n.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-[12px]">
                      <div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={n.severity === 'success' ? 'open' : n.severity} label={n.kind} />
                          <span className="font-semibold">{n.title}</span>
                        </div>
                        <p className="mt-1" style={{ color: 'var(--text-secondary)' }}>
                          {n.message}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="tabular-nums text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
                          {formatTimeShort(n.createdAt)}
                        </span>
                        {signedIn && !n.readAt && (
                          <button
                            type="button"
                            onClick={() => apiPost('/api/settings', { markNotificationReadId: n.id })}
                            className="rounded-[4px] border px-2 py-0.5 text-[11px]"
                            style={{ borderColor: 'var(--border-strong)' }}
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* VIEW: SYSTEM SETTINGS */}
          {section === 'settings' && (
            <div className="space-y-4 p-4">
              <h1 className="text-[16px] font-semibold">System Settings</h1>
              <div className="grid gap-4 lg:grid-cols-2">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await apiPost('/api/settings', {
                      poll_interval_sec: pollInterval,
                      webhook_url: webhookUrl,
                      ai_provider: 'none',
                    });
                    if (res) setStatusMessage('Settings saved.');
                  }}
                  className="space-y-3 rounded-[8px] border p-3.5 text-[12px]"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
                >
                  <h2 className="text-[13px] font-semibold">Scheduler &amp; Notifications</h2>
                  <label className="block">
                    <span className="mb-1 block" style={{ color: 'var(--text-secondary)' }}>
                      Default Stock Poll Interval (seconds, min 30)
                    </span>
                    <input
                      type="number"
                      min={30}
                      value={pollInterval}
                      onChange={(e) => setPollInterval(e.target.value)}
                      className="w-full rounded-[6px] border px-2.5 py-1.5 tabular-nums"
                      style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-window)' }}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block" style={{ color: 'var(--text-secondary)' }}>
                      Alert Webhook URL (Discord, Slack, Telegram sendMessage, ntfy, or generic JSON)
                    </span>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={webhookUrl}
                        onChange={(e) => setWebhookUrl(e.target.value)}
                        placeholder="https://ntfy.sh/your-private-topic"
                        className="w-full rounded-[6px] border px-2.5 py-1.5"
                        style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-window)' }}
                      />
                      <button
                        type="button"
                        disabled={!signedIn || webhookUrl.trim() === ''}
                        onClick={async () => {
                          const res = await apiPost('/api/settings', {
                            testWebhook: true,
                            webhook_url: webhookUrl,
                          });
                          if (res) setStatusMessage(`Test notification delivered (HTTP ${String(res.status)}).`);
                        }}
                        className="shrink-0 rounded-[6px] border px-3 py-1.5 font-medium disabled:opacity-50"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        Send Test
                      </button>
                    </div>
                  </label>
                  <div className="flex items-center justify-between pt-1">
                    <span style={{ color: 'var(--text-secondary)' }}>Runtime AI: Disabled (optional)</span>
                    <button
                      type="submit"
                      disabled={!signedIn}
                      className="rounded-[6px] px-3 py-1.5 font-medium disabled:opacity-50"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                    >
                      Save Settings
                    </button>
                  </div>
                </form>

                <div
                  className="space-y-3 rounded-[8px] border p-3.5 text-[12px]"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
                >
                  <h2 className="text-[13px] font-semibold">Database Backup &amp; Diagnostics</h2>
                  <p style={{ color: 'var(--text-secondary)' }}>
                    Creates an atomic SQLite WAL checkpoint backup via <code>VACUUM INTO</code> without stopping the service.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!signedIn}
                      onClick={async () => {
                        const res = await apiPost('/api/settings', { triggerBackup: true });
                        if (res?.backupFile) {
                          setStatusMessage(`Backup created: ${String(res.backupFile)}`);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[6px] border px-3 py-1.5 font-medium disabled:opacity-50"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      <Database className="h-3.5 w-3.5" /> Create SQLite Backup
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Right Inspector Panel (Docked on >=1280px, Drawer on <1280px) */}
        {(showInspector || mobileInspectorOpen) && (
          <aside
            aria-label="Details Inspector"
            className={`${
              mobileInspectorOpen ? 'absolute inset-y-0 right-0 z-30 block shadow-2xl xl:static xl:shadow-none' : 'hidden'
            } w-[320px] shrink-0 border-l ${showInspector ? 'xl:block' : 'xl:hidden'}`}
            style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
          >
            <InspectorPane
              selection={inspector}
              intents={state.intents}
              signedIn={signedIn}
              onClose={() => {
                setShowInspector(false);
                setMobileInspectorOpen(false);
              }}
              onPrepareCart={async (intentId, listingId) => {
                const res = await apiPost('/api/cart/prepare', { intentId, listingId });
                if (res) {
                  setSection('cart');
                  setStatusMessage('Assisted cart target prepared; awaiting manual confirmation.');
                }
              }}
              onConfirmCart={async (cartActionId) => {
                const res = await apiPost('/api/cart/confirm', { cartActionId, action: 'confirm' });
                if (res) setStatusMessage('Confirmed for manual checkout handoff.');
              }}
              onCancelCart={async (cartActionId) => {
                const res = await apiPost('/api/cart/confirm', { cartActionId, action: 'cancel' });
                if (res) setStatusMessage('Assisted cart lock released.');
              }}
            />
          </aside>
        )}
      </div>

      <SpotlightDialog
        open={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        state={state}
        onNavigate={(next) => setSection(next)}
        onSelectInspector={(sel) => {
          setInspector(sel);
          setShowInspector(true);
        }}
        onToggleTheme={toggleTheme}
      />

      <AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} onSuccess={refreshState} />
    </div>
  );
}
