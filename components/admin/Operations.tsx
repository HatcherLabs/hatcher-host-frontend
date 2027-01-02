import { useState } from "react";
import {
  ArrowUpRight,
  Activity,
  Users,
  Bot,
  Ticket,
  Network,
  CreditCard,
  ChartNoAxesCombined,
  ScrollText,
  Gauge,
  Cpu,
} from "lucide-react";
import type { InferenceDay } from "@/lib/api/types";

const sections = [
  ["overview", "Overview", Gauge],
  ["tickets", "Support", Ticket],
  ["users", "Users", Users],
  ["agents", "Agents", Bot],
  ["purchases", "Billing", CreditCard],
  ["costs", "AI costs", Cpu],
  ["analytics", "Analytics", ChartNoAxesCombined],
  ["health", "Health", Activity],
  ["egress", "Network", Network],
  ["audit", "Audit", ScrollText],
] as const;
export type Section = (typeof sections)[number][0];
type Jump = (value: Section) => void;

export function Navigation({
  current,
  jump,
  open,
}: {
  current: Section;
  jump: Jump;
  open: number;
}) {
  return (
    <nav
      aria-label="Admin sections"
      className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] p-2 xl:sticky xl:top-5"
    >
      <select
        aria-label="Admin section"
        value={current}
        onChange={(e) => jump(e.target.value as Section)}
        className="w-full rounded-lg bg-[var(--bg-elevated)] px-3 py-3 text-sm sm:hidden"
      >
        {sections.map(([key, label]) => (
          <option key={key} value={key}>
            {label}
            {key === "tickets" && open ? " (" + open + ")" : ""}
          </option>
        ))}
      </select>
      <div className="hidden sm:grid sm:grid-cols-5 gap-1 xl:flex xl:flex-col">
        {sections.map(([key, label, Icon]) => (
          <button
            type="button"
            key={key}
            aria-current={current === key ? "page" : undefined}
            onClick={() => jump(key)}
            className={`relative flex grow items-center justify-center xl:justify-start gap-2 rounded-lg px-2 xl:px-3 py-2.5 text-[13px] font-medium transition-colors focus-visible:outline-2 ${current === key ? "bg-[var(--text-primary)] text-[var(--bg-base)]" : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"}`}
          >
            <Icon size={15} />
            {label}
            {key === "tickets" && open > 0 && (
              <span className="rounded-full bg-amber-300 px-1.5 text-[11px] font-bold text-black">
                {open}
              </span>
            )}
          </button>
        ))}
      </div>
    </nav>
  );
}

export function rollup(rows: InferenceDay[]) {
  const sums = {
    calls: 0,
    paid: 0,
    missing: 0,
    credits: 0,
    tariff: 0,
    comparablePaid: 0,
    checked: 0,
    shortfalls: 0,
  };
  for (const row of rows)
    for (const key of Object.keys(sums) as (keyof typeof sums)[])
      sums[key] += row[key];
  return sums;
}
const number = (v: number) => v.toLocaleString("en-US");
const usd = (v: number, digits = 2) =>
  "$" +
  v.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
const small = "text-xs text-[var(--text-muted)]";
const panel =
  "min-w-0 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-elevated)]";
const today = () => new Date().toISOString().slice(0, 10);

function Metrics({ items }: { items: [string, string, string][] }) {
  return (
    <dl
      className={
        panel + " grid grid-cols-2 lg:grid-cols-4 overflow-hidden tabular-nums"
      }
    >
      {items.map(([name, value, note], i) => (
        <div
          key={name}
          className={`min-w-0 p-4 sm:p-5 ${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t lg:border-t-0 lg:border-l" : ""} border-[var(--border-default)]`}
        >
          <dt className={small}>{name}</dt>
          <dd className="my-1 break-words text-xl font-semibold tracking-tight sm:text-2xl">
            {value}
          </dd>
          <dd className={small}>{note}</dd>
        </div>
      ))}
    </dl>
  );
}

type Stats = {
  totalUsers: number;
  totalAgents: number;
  activeAgents: number;
  newUsersToday?: number;
  newAgentsToday?: number;
  totalMessages: number;
  totalRevenueUsd: number;
  revenueToday?: number;
  newUsersLast7d: number;
  revenueWeek?: number;
  inference?: InferenceDay[] | null;
};
export function Growth({ users, agents }: { users?: number; agents?: number }) {
  return (
    <dl
      aria-label="New users and agents in the last 24 hours"
      className="grid grid-cols-2 gap-3"
    >
      {(
        [
          ["New users", users, Users],
          ["New agents", agents, Bot],
        ] as const
      ).map(([label, count, Icon]) => (
        <div
          key={label}
          className="card flex min-w-0 flex-wrap items-center justify-between gap-2 p-3 sm:px-5 sm:py-4"
        >
          <dt className="flex items-center gap-3 text-sm font-medium">
            <Icon
              aria-hidden="true"
              size={20}
              className="hidden text-[var(--color-accent)] sm:block"
            />
            <span>
              {label}
              <span className={"block " + small}>Last 24 hours</span>
            </span>
          </dt>
          <dd className="text-2xl font-semibold tabular-nums tracking-tight">
            {count == null ? (
              <span aria-label="Unavailable">—</span>
            ) : (
              number(count)
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Snapshot({
  stats: s,
  jump,
  open,
  progress,
  live,
}: {
  stats: Stats;
  jump: Jump;
  open: number;
  progress: number;
  live: {
    onlineUsers: number;
    pageViewsToday: number;
    uniqueVisitors: number;
    timestamp: string;
  } | null;
}) {
  const totals = rollup(s.inference ?? []);
  const current = rollup((s.inference ?? []).filter((r) => r.day === today()));
  const actions: [Section, string, string, string][] = [
    [
      "tickets",
      "Support · latest 100",
      open + " open",
      progress + " in progress",
    ],
    [
      "costs",
      "Below cost",
      s.inference ? number(totals.shortfalls) : "—",
      s.inference
        ? number(totals.checked) + " checked · 7 days"
        : "Unavailable",
    ],
    [
      "costs",
      "Missing receipts",
      s.inference ? number(totals.missing) : "—",
      "Surplus · 7 days",
    ],
  ];
  return (
    <div className="space-y-4">
      <Metrics
        items={[
          [
            "Accounts",
            number(s.totalUsers),
            number(s.totalMessages) + " messages",
          ],
          [
            "Signups today · UTC",
            s.newUsersToday == null ? "—" : number(s.newUsersToday),
            number(s.newUsersLast7d) + " in 7 days",
          ],
          [
            "Active agents",
            number(s.activeAgents),
            number(s.totalAgents) +
              " created · " +
              (s.newAgentsToday ?? "—") +
              " today",
          ],
          [
            "AI spend today · UTC",
            !s.inference || current.calls === current.missing
              ? "—"
              : usd(current.paid, 4),
            s.inference
              ? number(current.calls - current.missing) +
                " of " +
                number(current.calls) +
                " receipts"
              : "Unavailable",
          ],
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <section className={panel + " p-5 flex flex-col justify-between gap-5"}>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Audience</h2>
            <span className={small}>
              {live
                ? "Updated " + new Date(live.timestamp).toLocaleTimeString()
                : "Waiting for activity data"}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3 tabular-nums">
            {(["Online now", "Unique visitors", "Views today"] as const).map(
              (label, i) => (
                <div key={label}>
                  <div
                    className={
                      "text-2xl tracking-tight font-semibold " +
                      (i === 0 ? "text-[var(--color-accent)]" : "")
                    }
                  >
                    {live
                      ? number(
                          [
                            live.onlineUsers,
                            live.uniqueVisitors,
                            live.pageViewsToday,
                          ][i],
                        )
                      : "—"}
                  </div>
                  <div className={small}>{label}</div>
                </div>
              ),
            )}
          </div>
        </section>
        <section className={panel + " px-5 py-4"}>
          <h2 className="mb-2 font-semibold">Review queue</h2>
          {actions.map(([key, title, value, detail]) => (
            <button
              key={title}
              type="button"
              onClick={() => jump(key)}
              className="flex w-full items-center gap-3 border-t border-[var(--border-default)] py-2.5 text-left text-sm hover:text-[var(--color-accent)]"
            >
              <span className="flex-1">
                {title}
                <span className={"block " + small}>{detail}</span>
              </span>
              <strong className="tabular-nums">{value}</strong>
              <ArrowUpRight size={15} />
            </button>
          ))}
        </section>
      </div>
    </div>
  );
}

export function Inference({ rows }: { rows?: InferenceDay[] | null }) {
  const [daily, setDaily] = useState(false);
  if (!rows)
    return (
      <p role="status">Inference data is unavailable. Refresh to retry.</p>
    );
  const selected = daily ? rows.filter((r) => r.day === today()) : rows;
  const total = rollup(selected);
  const groups = Array.from(
    new Set(selected.map((r) => r.category)),
    (category) => ({
      category,
      ...rollup(selected.filter((r) => r.category === category)),
    }),
  ).sort((a, b) => b.paid - a.paid);
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Surplus inference</h2>
        <div className="flex gap-1">
          {["Today", "7 days"].map((label, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={daily === (i === 0)}
              onClick={() => setDaily(i === 0)}
              className="rounded-lg px-3 py-2 text-sm aria-pressed:bg-[var(--bg-elevated)] aria-pressed:text-[var(--color-accent)]"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <Metrics
        items={[
          [
            "Confirmed spend",
            total.calls > total.missing ? usd(total.paid, 6) : "—",
            number(total.missing) + " missing receipts",
          ],
          [
            "Savings vs tariff",
            total.tariff ? usd(total.tariff - total.comparablePaid, 4) : "—",
            total.tariff
              ? ((1 - total.comparablePaid / total.tariff) * 100).toFixed(1) +
                "% on matched calls"
              : "No comparison",
          ],
          [
            "Credits used",
            number(total.credits),
            "Includes grants and staking",
          ],
          [
            "Below cost",
            number(total.shortfalls),
            number(total.checked) + " requests checked",
          ],
        ]}
      />
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
          <thead className={small}>
            <tr>
              {[
                "Category",
                "Calls",
                "Confirmed USD",
                "Missing",
                "Credits",
                "Below cost",
              ].map((name, i) => (
                <th key={name} className={i ? "pl-6 py-3" : "text-left pr-8"}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((row) => (
              <tr
                key={row.category}
                className="border-t border-[var(--border-default)]"
              >
                <th className="pr-8 py-3 text-left" scope="row">
                  {row.category}
                </th>
                <td>{number(row.calls)}</td>
                <td className="pl-6">
                  {row.calls === row.missing ? "—" : usd(row.paid, 6)}
                  <div className="mt-1 h-1 rounded-full bg-[var(--border-default)]">
                    <div
                      className="h-full rounded-full bg-[var(--color-accent)]"
                      style={{
                        width:
                          (total.paid ? (100 * row.paid) / total.paid : 0) +
                          "%",
                      }}
                    />
                  </div>
                </td>
                <td>{row.missing}</td>
                <td>{number(row.credits)}</td>
                <td>
                  {row.checked ? row.shortfalls + " / " + row.checked : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!groups.length && (
          <p className="py-4 text-sm">No inference events for this period.</p>
        )}
      </div>
      <p className={small}>
        UTC calendar days. Includes recorded Hatcher requests only. Missing
        receipts are excluded from spend and savings. Undercharge detection
        compares confirmed spend with finalized credits at $0.001 each. Credits
        are not cash revenue.
      </p>
    </section>
  );
}
