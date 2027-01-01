import React from "react";
import type {
  AdminPayment,
  AdminOverviewExtras,
  SalesCounts,
} from "@/lib/api/types";
import { formatFeatureKey } from "@/lib/feature-labels";
import { paymentAmount } from "@/lib/payment-display";

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
const railName = (key: string) =>
  (
    ({
      app_store: "App Store",
      google_play: "Google Play",
      stripe: "Stripe",
      hatch: "HATCHER",
      sol: "SOL",
      usdc: "USDC",
      "solana-x402-usdc": "x402 USDC",
    }) as Record<string, string>
  )[key] ?? key;
export function isSale(
  p: Pick<AdminPayment, "status" | "paymentToken" | "paymentEnvironment">,
) {
  return (
    p.status === "confirmed" &&
    p.paymentToken !== "credits" &&
    (p.paymentToken !== "app_store" || p.paymentEnvironment === "Production")
  );
}

export function Sales({
  stats,
  extras,
  recent,
  billing,
  customer,
}: {
  stats: {
    sales?: SalesCounts;
    revenueToday?: number;
    revenueWeek?: number;
    totalRevenueUsd: number;
  };
  extras?: AdminOverviewExtras | null;
  recent?: AdminPayment[] | null;
  billing: () => void;
  customer: (id: string) => void;
}) {
  const s = stats.sales;
  const periods: [string, number | undefined, number | undefined][] = [
    ["Today · UTC", stats.revenueToday, s?.today],
    ["7 days · UTC", stats.revenueWeek, s?.week],
    ["Last 30 days", s?.monthUsd, s?.month],
    ["All time", stats.totalRevenueUsd, s?.lifetime],
  ];
  const rails = Object.entries(extras?.revenueByRail ?? {})
    .filter(([, v]) => v.txs > 0)
    .sort((a, b) => b[1].usd - a[1].usd);
  const max = rails[0]?.[1].usd || 1;
  const muted = "text-xs text-[var(--text-muted)]";
  const sales = recent?.filter(isSale).slice(0, 5);
  return (
    <section className="card space-y-4 p-4 sm:p-5" aria-label="Sales">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Sales</h2>
        <button
          type="button"
          onClick={billing}
          className="text-sm font-medium text-[var(--color-accent)]"
        >
          All payments →
        </button>
      </header>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {periods.map(([label, amount, count]) => (
          <div
            key={label}
            className="min-w-0 rounded-xl bg-[var(--bg-elevated)] p-3 sm:p-4"
          >
            <dt className={muted}>{label}</dt>
            <dd className="my-1 text-lg font-semibold tracking-tight sm:text-2xl">
              {s && amount != null ? money.format(amount) : "—"}
            </dd>
            <dd className={muted}>
              {count != null
                ? count.toLocaleString("en-US") +
                  (count === 1 ? " sale" : " sales")
                : "Unavailable"}
            </dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <div className="min-w-0">
          <h3 className="mb-2 text-sm font-medium">Recent sales</h3>
          {sales?.length ? (
            sales.map((p) => (
              <button
                type="button"
                key={p.id}
                onClick={() => customer(p.userId)}
                className="flex w-full items-center justify-between gap-3 border-t border-[var(--border-default)] py-2 text-left text-sm hover:text-[var(--color-accent)]"
              >
                <span className="min-w-0">
                  <span className="block truncate">
                    {p.userUsername
                      ? "@" + p.userUsername
                      : p.userAccountKind === "ios_guest"
                        ? "iOS guest"
                        : "Account"}{" "}
                    · {formatFeatureKey(p.featureKey)}
                  </span>
                  <span className={muted}>
                    {new Date(p.createdAt).toLocaleDateString("en-GB", {
                      timeZone: "UTC",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}{" "}
                    · {railName(p.paymentToken ?? "Legacy")}
                  </span>
                </span>
                <span className="shrink-0 font-medium">{paymentAmount(p)}</span>
              </button>
            ))
          ) : (
            <p className={muted}>
              {recent === undefined
                ? "Loading sales…"
                : recent === null
                  ? "Sales history unavailable"
                  : "No eligible sales in the last 50 confirmations."}
            </p>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="mb-2 text-sm font-medium">
            Payment methods · all time
          </h3>
          {s && rails.length ? (
            rails.map(([name, v]) => (
              <div key={name} className="flex items-center gap-3 py-1 text-xs">
                <span className="w-24">
                  {railName(name)} · {v.txs}
                </span>
                <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    className="h-full rounded-full bg-[var(--color-accent)]"
                    style={{ width: (100 * v.usd) / max + "%" }}
                  />
                </div>
                <span className="w-20 text-right">
                  {v.usd ? money.format(v.usd) : "—"}
                </span>
              </div>
            ))
          ) : (
            <p className={muted}>No breakdown available</p>
          )}
          {extras?.revenueByCurrency
            ?.filter((r) => r.currency !== "USD")
            .map((r) => (
              <p key={r.currency} className={muted}>
                Google Play · {r.amount.toFixed(2)} {r.currency} · {r.payments}{" "}
                payments
              </p>
            ))}
        </div>
      </div>
      {s && extras && (
        <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-[var(--border-default)] pt-3 text-xs">
          <span>
            New · 30d{" "}
            <strong>
              {money.format(extras.revenueNewVsRenewal30d.newUsd)}
            </strong>
          </span>
          <span>
            Repeat · 30d{" "}
            <strong>
              {money.format(extras.revenueNewVsRenewal30d.renewalUsd)}
            </strong>
          </span>
          <span>
            Active feature holders <strong>{extras.activePayingUsers}</strong>
          </span>
          <span>
            Lifetime claimed{" "}
            <strong>
              {extras.foundingSlots.taken}/{extras.foundingSlots.max}
            </strong>
          </span>
          {extras.foundersAnnual && (
            <span>
              Annual claimed{" "}
              <strong>
                {extras.foundersAnnual.claimed}/{extras.foundersAnnual.maxSlots}
              </strong>
            </span>
          )}
        </div>
      )}
      <p className={muted}>
        Confirmed sales before fees. USD totals exclude payments without a USD
        amount. Internal credits and unverified or sandbox Apple purchases are
        excluded.
      </p>
    </section>
  );
}
