'use client';

import { useState } from 'react';
import { CalendarDays, ExternalLink, RefreshCw, ShieldAlert } from 'lucide-react';
import type {
  NatureCalendarDay,
  NatureReservationPlan,
  NatureReservationTarget,
} from '@reserve/contracts';
import { StatusBadge } from './StatusDot';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SEASON_MONTHS = ['2026-11', '2026-12', '2027-01', '2027-02'];

export function OmkoiCalendarView({
  target,
  days,
  plans,
  signedIn,
  onSelectDay,
  onRefreshMonth,
  onCreatePlan,
}: {
  target: NatureReservationTarget | undefined;
  days: NatureCalendarDay[];
  plans: NatureReservationPlan[];
  signedIn: boolean;
  onSelectDay: (day: NatureCalendarDay) => void;
  onRefreshMonth: (monthIso: string) => Promise<void>;
  onCreatePlan: (input: {
    targetId: string;
    preferredDate: string;
    alternativeDates: string[];
    participantCount: number;
  }) => Promise<void>;
}) {
  const [selectedMonth, setSelectedMonth] = useState(days[0]?.date.slice(0, 7) || '2026-12');
  const [refreshing, setRefreshing] = useState(false);
  const [preferredDate, setPreferredDate] = useState('2026-12-05');
  const [altDatesText, setAltDatesText] = useState('2026-12-06, 2026-12-12');
  const [participantCount, setParticipantCount] = useState(2);
  const [savingPlan, setSavingPlan] = useState(false);

  if (!target) {
    return (
      <div className="p-6 text-[13px]" style={{ color: 'var(--text-secondary)' }}>
        No nature reservation target configured.
      </div>
    );
  }

  const monthDays = days.filter((d) => d.date.startsWith(selectedMonth));
  const firstDayOfWeek = monthDays[0]
    ? new Date(`${monthDays[0].date}T00:00:00Z`).getUTCDay()
    : 0;

  async function handleMonthChange(monthIso: string) {
    setSelectedMonth(monthIso);
    if (!signedIn) return;
    setRefreshing(true);
    try {
      await onRefreshMonth(monthIso);
    } finally {
      setRefreshing(false);
    }
  }

  async function handlePlanSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target || !signedIn) return;
    setSavingPlan(true);
    try {
      const alternativeDates = altDatesText
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));
      await onCreatePlan({
        targetId: target.id,
        preferredDate,
        alternativeDates,
        participantCount,
      });
    } finally {
      setSavingPlan(false);
    }
  }

  return (
    <div className="space-y-4 p-4">
      <div
        className="flex flex-wrap items-start justify-between gap-3 border-b pb-3"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h1 className="text-[16px] font-semibold">{target.nameTh}</h1>
            <StatusBadge status={target.status} />
          </div>
          <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
            {target.nameEn} · Season {target.seasonStart} to {target.seasonEnd} · Daily limit{' '}
            <span className="tabular-nums font-medium">{target.dailyQuota ?? '—'}</span> · Closed Wednesdays
          </p>
          <p className="mt-1 text-[12px]" style={{ color: 'var(--status-warn)' }}>
            {target.registrationNoticeTh}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex flex-wrap rounded-[6px] border p-0.5" style={{ borderColor: 'var(--border-hairline)' }}>
            {SEASON_MONTHS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleMonthChange(m)}
                className="whitespace-nowrap rounded-[4px] px-2 py-1 text-[11px] font-medium tabular-nums"
                style={{
                  backgroundColor: selectedMonth === m ? 'var(--accent)' : 'transparent',
                  color: selectedMonth === m ? 'var(--accent-fg)' : 'var(--text-secondary)',
                }}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!signedIn || refreshing}
            onClick={() => handleMonthChange(selectedMonth)}
            className="inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-[12px] font-medium disabled:opacity-50"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Inspect Month
          </button>

          <a
            href={target.targetUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-[6px] border px-2.5 py-1 text-[12px] font-medium"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--accent)' }}
          >
            Portal <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* Calendar Grid */}
      <div
        className="overflow-hidden rounded-[8px] border"
        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
      >
        <div
          className="grid grid-cols-7 border-b text-[11px] font-semibold"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-sidebar)' }}
        >
          {WEEKDAYS.map((wd) => (
            <div key={wd} className="px-2 py-1.5 text-center" style={{ color: 'var(--text-secondary)' }}>
              {wd}
            </div>
          ))}
        </div>

        {monthDays.length === 0 ? (
          <div className="p-6 text-center text-[12px]" style={{ color: 'var(--text-secondary)' }}>
            No cached calendar days for {selectedMonth}. Sign in and click &ldquo;Inspect Month&rdquo; to evaluate.
          </div>
        ) : (
          <div className="grid grid-cols-7">
            {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
              <div
                key={`pad-${idx}`}
                className="min-h-[68px] border-b border-r"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-window)' }}
              />
            ))}
            {monthDays.map((day) => {
              const dayNum = day.date.slice(8);
              const isOpen = day.status === 'open';
              const isClosedWed = day.status === 'closed_weekday';
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => onSelectDay(day)}
                  className="flex min-h-[68px] flex-col justify-between border-b border-r p-1.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="tabular-nums text-[12px] font-semibold">{dayNum}</span>
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: isOpen
                          ? 'var(--status-ok)'
                          : isClosedWed
                            ? 'var(--status-muted)'
                            : 'var(--status-warn)',
                      }}
                    />
                  </div>
                  <div className="text-[10px] leading-tight" style={{ color: 'var(--text-secondary)' }}>
                    {isOpen
                      ? day.remainingQuota !== null
                        ? `${day.remainingQuota}/${day.totalQuota ?? 230}`
                        : `Open · ${day.totalQuota ?? 230}`
                      : isClosedWed
                        ? 'Wed closed'
                        : day.status.replace(/_/g, ' ')}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Reservation Plan & Human Verification Gate */}
      <div className="grid gap-4 lg:grid-cols-2">
        <form
          onSubmit={handlePlanSubmit}
          className="rounded-[8px] border p-3.5"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
        >
          <h2 className="mb-2.5 text-[13px] font-semibold">Watch &amp; Pre-flight Planner</h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="text-[12px]">
              <span className="mb-1 block" style={{ color: 'var(--text-secondary)' }}>
                Preferred Date
              </span>
              <input
                type="date"
                required
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full rounded-[6px] border px-2 py-1 text-[12px] tabular-nums"
                style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-window)' }}
              />
            </label>
            <label className="text-[12px]">
              <span className="mb-1 block" style={{ color: 'var(--text-secondary)' }}>
                Participants (1–20)
              </span>
              <input
                type="number"
                min={1}
                max={20}
                required
                value={participantCount}
                onChange={(e) => setParticipantCount(Number(e.target.value))}
                className="w-full rounded-[6px] border px-2 py-1 text-[12px] tabular-nums"
                style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-window)' }}
              />
            </label>
          </div>
          <label className="mt-2.5 block text-[12px]">
            <span className="mb-1 block" style={{ color: 'var(--text-secondary)' }}>
              Alternative Dates (comma-separated YYYY-MM-DD)
            </span>
            <input
              type="text"
              value={altDatesText}
              onChange={(e) => setAltDatesText(e.target.value)}
              className="w-full rounded-[6px] border px-2 py-1 text-[12px] tabular-nums"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-window)' }}
            />
          </label>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              {signedIn ? 'Pauses strictly before ID upload & reCAPTCHA.' : 'Sign in to create or evaluate plans.'}
            </span>
            <button
              type="submit"
              disabled={!signedIn || savingPlan}
              className="rounded-[6px] px-3 py-1.5 text-[12px] font-medium disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              {savingPlan ? 'Evaluating…' : 'Save & Evaluate'}
            </button>
          </div>
        </form>

        <div
          className="rounded-[8px] border p-3.5"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-content)' }}
        >
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[13px] font-semibold">Active Reservation Plans</h2>
            <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--status-warn)' }}>
              <ShieldAlert className="h-3.5 w-3.5" /> No auto-booking
            </span>
          </div>
          {plans.length === 0 ? (
            <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
              {signedIn ? 'No reservation plans yet.' : 'Sign in as operator to view saved reservation plans.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className="rounded-[6px] border p-2.5 text-[12px]"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-window)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold tabular-nums">
                      Preferred: {p.preferredDate} ({p.participantCount} pax)
                    </span>
                    <StatusBadge status={p.status} />
                  </div>
                  <div className="mt-1 text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    Alternatives: {p.alternativeDates.join(', ') || 'None'} · Matched:{' '}
                    <strong>{p.matchedDate ?? 'Waiting'}</strong>
                  </div>
                  {p.preflightChecklist.length > 0 && (
                    <ul className="mt-2 space-y-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {p.preflightChecklist.map((step) => (
                        <li key={step}>• {step}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
