import React from "react";
import type { InferenceDay, ReconciliationStatus } from "@/lib/api/types";

export function matches(query: string, ...values: unknown[]) {
  const term = query.trim().toLowerCase();
  return (
    !term ||
    values.some((value) =>
      String(value ?? "")
        .toLowerCase()
        .includes(term),
    )
  );
}

export function Find({
  value,
  change,
  label,
  count,
  total,
  option,
  toggle,
  checked,
}: {
  value: string;
  change: (v: string) => void;
  label: string;
  count: number;
  total: number;
  option?: string;
  toggle?: (value: boolean) => void;
  checked?: boolean;
}) {
  return (
    <div className="my-4 flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => change(e.target.value)}
        className="min-w-0 grow basis-56 rounded-lg border border-[var(--border-default)] bg-[var(--bg-base)] p-3 text-sm text-[var(--text-primary)]"
      />
      {toggle && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => toggle(e.target.checked)}
          />
          {option}
        </label>
      )}
      <span role="status">
        {count} of {total} loaded
      </span>
      {(value || checked) && (
        <button
          type="button"
          className="p-2 text-[var(--color-accent)]"
          onClick={() => {
            change("");
            toggle?.(false);
          }}
        >
          Reset
        </button>
      )}
    </div>
  );
}

export function Strip({
  items,
}: {
  items: [string, number | string, boolean?][];
}) {
  return (
    <dl className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--border-default)] lg:grid-cols-4">
      {items.map(([label, value, warn]) => (
        <div key={label} className="min-w-0 bg-[var(--bg-elevated)] px-4 py-3">
          <dt className="text-xs text-[var(--text-muted)]">{label}</dt>
          <dd
            className={
              "mt-1 text-xl font-semibold tracking-tight tabular-nums " +
              (warn ? "text-amber-500" : "text-[var(--text-primary)]")
            }
          >
            {value.toLocaleString("en-US")}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function costCsv(rows: InferenceDay[]) {
  // Export only daily totals. Leave unknown amounts blank.
  const table = rows.map((r) =>
    [
      r.day.replace(/[^0-9-]/g, ""),
      r.category.replace(/[^A-Za-z ]/g, "").trim(),
      r.calls,
      r.calls - r.missing,
      r.missing,
      r.reconciled ?? "",
      r.calls > r.missing ? r.paid.toFixed(6) : "",
      r.tariff > 0 ? r.tariff.toFixed(6) : "",
      r.tariff > 0 ? (r.tariff - r.comparablePaid).toFixed(6) : "",
      r.credits,
      r.staking ?? "",
      r.checked,
      r.shortfalls,
    ].join(","),
  );
  return [
    "day_utc,category,calls,confirmed,missing,recovered,confirmed_usd,matched_tariff_usd,matched_savings_usd,credits,single_source_staking_credits,checked,below_cost",
    ...table,
  ].join("\r\n");
}

export function Receipts({
  rows,
  status,
  day,
}: {
  rows: InferenceDay[];
  status?: ReconciliationStatus | null;
  day: string;
}) {
  const days = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.parse(day + "T00:00:00Z") - (6 - i) * 86400000)
      .toISOString()
      .slice(0, 10),
  );
  const points = days.map((date) =>
    rows
      .filter((r) => r.day === date)
      .reduce(
        (s, r) => ({
          date,
          paid: s.paid + r.paid,
          missing: s.missing + r.missing,
          calls: s.calls + r.calls,
        }),
        { date, paid: 0, missing: 0, calls: 0 },
      ),
  );
  const max = Math.max(0.000001, ...points.map((p) => p.paid));
  const calls = points.reduce((s, p) => s + p.calls, 0),
    missing = points.reduce((s, p) => s + p.missing, 0);
  return (
    <section className="card space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Receipt coverage</h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Last 7 days · UTC · today is partial
          </p>
        </div>
        <div
          role="status"
          className={
            "text-xs " +
            (status?.state === "ok"
              ? "text-[var(--text-secondary)]"
              : "text-amber-500")
          }
        >
          {status ? (
            <>
              {
                {
                  ok: "Last check",
                  error: "Check failed",
                  partial: "Partial check",
                }[status.state]
              }{" "}
              ·{" "}
              {new Date(status.checkedAt).toLocaleString("en-GB", {
                timeZone: "UTC",
              })}{" "}
              UTC
              {status.state !== "error" && (
                <div className="mt-1">
                  Last scan · {status.matched} recovered · {status.pending}{" "}
                  pending in batch
                </div>
              )}
            </>
          ) : (
            "Last check unavailable"
          )}
        </div>
      </div>
      <Strip
        items={[
          ["Confirmed calls", calls - missing],
          ["Missing receipts", missing, missing > 0],
          [
            "Recovered from ledger",
            rows.every((r) => r.reconciled != null)
              ? rows.reduce((s, r) => s + (r.reconciled ?? 0), 0)
              : "—",
          ],
          [
            "Staking credits¹",
            rows.every((r) => r.staking != null)
              ? rows.reduce((s, r) => s + (r.staking ?? 0), 0)
              : "—",
          ],
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Confirmed spend by day</h3>
        {rows.length > 0 && (
          <a
            download={"surplus-7d-" + day + ".csv"}
            href={
              "data:text/csv;charset=utf-8," + encodeURIComponent(costCsv(rows))
            }
            className="rounded-lg border border-[var(--border-default)] px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
          >
            Export 7 days · CSV
          </a>
        )}
      </div>
      {points.map((p) => (
        <div
          key={p.date}
          className="flex items-center gap-3 text-xs tabular-nums"
        >
          <time dateTime={p.date}>{p.date.slice(5)}</time>
          <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className="h-full rounded-full bg-[var(--color-accent)]"
              style={{ width: (p.paid / max) * 100 + "%" }}
            />
          </div>
          <span className="w-24 text-right">
            {p.calls > p.missing ? "$" + p.paid.toFixed(6) : "—"}
          </span>
          <span
            className={
              "w-20 text-right " +
              (p.missing ? "text-amber-500" : "text-[var(--text-muted)]")
            }
          >
            {p.calls - p.missing}/{p.calls} calls
          </span>
        </div>
      ))}
      <p className="text-xs leading-relaxed text-[var(--text-muted)]">
        Every 5 minutes, missing costs from the last 30 days are checked against
        Surplus. Credits stay unchanged. ¹ Only single-source staking
        allocations are counted.
      </p>
    </section>
  );
}
