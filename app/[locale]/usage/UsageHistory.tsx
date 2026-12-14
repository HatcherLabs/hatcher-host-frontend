"use client";
import { useState } from "react";
import styles from "./page.module.css";
export type UsageDay = {
  date: string;
  users: number;
  newUsers: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
};
export function bucketHistory(days: UsageDay[], period: string) {
  const grouped = new Map<string, UsageDay>();
  for (const day of days) {
    const date = new Date(day.date);
    if (period === "Weekly")
      date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    if (period === "Monthly") date.setUTCDate(1);
    const key = date.toISOString().slice(0, 10);
    const row = grouped.get(key) ?? {
      date: key,
      users: 0,
      newUsers: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
    };
    row.users = day.users;
    for (const field of ["newUsers", "inputTokens", "outputTokens", "totalTokens"] as const)
      row[field] += day[field];
    grouped.set(key, row);
  }
  return Array.from(grouped.values());
}
export function UsageHistory({ history }: { history: UsageDay[] }) {
  const [range, setRange] = useState("ALL");
  const [period, setPeriod] = useState("Monthly");
  const [hover, setHover] = useState<number | null>(null);
  const rows = bucketHistory(
    range === "ALL" ? history : history.slice(-Number(range)),
    period,
  );
  const current = rows[hover ?? -1] ?? rows[rows.length - 1];
  const fmt = (n: number) => n.toLocaleString("en");
  return (
    <>
      <div className={styles.chartHeader}>
        <div>
          <p>Platform history · UTC</p>
          <h2 id="daily-volume-title">Tokens and users</h2>
        </div>
        <div className={styles.filters}>
          <select
            aria-label="History range"
            value={range}
            onChange={(e) => {
              setRange(e.target.value);
              setPeriod(
                Number(e.target.value) <= 30
                  ? "Daily"
                  : e.target.value === "ALL"
                    ? "Monthly"
                    : "Weekly",
              );
              setHover(null);
            }}
          >
            {Object.entries({
              "7": "7D",
              "30": "30D",
              "90": "90D",
              "180": "180D",
              ALL: "All time",
            }).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="Group by"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              setHover(null);
            }}
          >
            {["Daily", "Weekly", "Monthly"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
      </div>
      {(["totalTokens", "users"] as const).map((field) => {
        const max = Math.max(1, ...rows.map((row) => row[field]));
        return (
          <div key={field} className={styles.historyPlot}>
            <strong>
              {field === "users" ? "Total users" : "Tokens"} · {fmt(current[field])}
            </strong>
            <p>
              {current.date} ·{" "}
              {field === "users"
                ? fmt(current.newUsers) + " new users"
                : fmt(current.inputTokens) +
                  " input / " +
                  fmt(current.outputTokens) +
                  " output"}
            </p>
            <div className={styles.bars} onMouseLeave={() => setHover(null)}>
              {rows.map((row, index) => (
                <button
                  type="button"
                  key={row.date}
                  aria-label={row.date + " " + fmt(row[field]) + " " + field}
                  onFocus={() => setHover(index)}
                  onMouseEnter={() => setHover(index)}
                  onClick={() => setHover(index)}
                  data-active={current === row}
                >
                  <span
                    style={{
                      height: (100 * row[field]) / max + "%",
                      background: field === "users" ? "#38bfa6" : "#489aed",
                    }}
                  />
                </button>
              ))}
            </div>
            <div className={styles.chartFooter}>
              <span>{rows[0].date}</span>
              <span>{history[history.length - 1].date}</span>
            </div>
          </div>
        );
      })}
    </>
  );
}
