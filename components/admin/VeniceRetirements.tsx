import React from 'react';
import type { VeniceRetirementReport } from '@/lib/api/types';

export default function VeniceRetirements({
  report,
}: {
  report?: VeniceRetirementReport | null;
}) {
  const now = Date.now();
  const stale = !report || report.failed || now - Date.parse(report.checkedAt) > 26 * 3600000;
  const items = report?.items ?? [];
  const urgent = items.some((item) => Date.parse(item.removal) - now <= 7 * 86400000);
  return (
    <section
      aria-label="Venice model retirements"
      className="card glass-noise p-4 sm:p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">
          Venice model retirements{' '}
          {items.length > 0 && (
            <span className={urgent ? 'text-red-400' : 'text-amber-400 [.light_&]:text-orange-700'}>
              · {items.length} scheduled
            </span>
          )}
        </h2>
        <a
          className="text-xs underline"
          href="https://docs.venice.ai/overview/deprecations"
          target="_blank"
          rel="noopener noreferrer"
        >
          Venice notices ↗
        </a>
      </div>
      {stale && (
        <p role="alert" className="text-sm text-amber-400 [.light_&]:text-orange-700">
          Daily check unavailable or overdue. Verify the schedule with Venice.
        </p>
      )}
      {!stale && !items.length && (
        <p className="text-sm">No scheduled retirements in the hosted catalog.</p>
      )}
      {items.length > 0 && (
        <ul className="divide-y divide-white/10" role={urgent ? 'alert' : undefined}>
          {items.map((item) => (
            <li
              key={item.model}
              className="grid gap-1 py-2 text-xs sm:grid-cols-[7rem_1fr_auto] sm:gap-4 sm:items-center"
            >
              <time
                dateTime={item.removal}
                className={
                  Date.parse(item.removal) - now <= 7 * 86400000
                    ? 'font-semibold text-red-400'
                    : 'text-amber-400 [.light_&]:text-orange-700'
                }
              >
                {item.removal.slice(0, 10)} UTC
              </time>
              <div className="break-all font-mono">
                {item.model} → {item.replacement ?? 'No replacement announced'}
              </div>
              <span
                className={
                  item.automatic ? 'text-[var(--text-muted)]' : 'font-semibold text-amber-400 [.light_&]:text-orange-700'
                }
              >
                {item.automatic ? 'Venice auto-remap' : 'Manual migration required'}
              </span>
            </li>
          ))}
        </ul>
      )}
      {report && (
        <p className="text-xs text-[var(--text-muted)]">
          Last successful check · {report.checkedAt.slice(0, 16).replace('T', ' ')} UTC ·
          Checked daily
        </p>
      )}
    </section>
  );
}
