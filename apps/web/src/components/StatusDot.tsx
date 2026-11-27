'use client';

import { statusTone } from './types';

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const tone = statusTone(status);
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-[4px] px-1.5 py-0.5 text-[11px] font-medium capitalize leading-tight whitespace-nowrap"
      style={{ color: tone.color, backgroundColor: tone.bg }}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full shrink-0"
        style={{ backgroundColor: tone.color }}
      />
      {label ?? tone.label}
    </span>
  );
}
