import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Sales, isSale } from "./Sales";

it("keeps test purchases and internal credits out of recent sales", () => {
  const apple = { status: "confirmed", paymentToken: "app_store" } as const;
  expect(isSale({ ...apple, paymentEnvironment: "Production" })).toBe(true);
  expect(isSale({ ...apple, paymentEnvironment: "Sandbox" })).toBe(false);
  expect(isSale(apple)).toBe(false);
  expect(isSale({ ...apple, paymentToken: "credits" })).toBe(false);
  expect(isSale({ status: "refunded", paymentToken: "stripe" })).toBe(false);
  expect(isSale({ status: "confirmed", paymentToken: "google_play" })).toBe(
    true,
  );
});
it("puts sales periods and counts on the dashboard without opening billing", () => {
  const html = renderToStaticMarkup(
    <Sales
      billing={() => {}}
      customer={() => {}}
      stats={{
        totalRevenueUsd: 1000,
        revenueWeek: 99,
        revenueToday: 0,
        sales: { today: 0, week: 1, month: 3, lifetime: 12, monthUsd: 250 },
      }}
    />,
  );
  for (const label of [
    "Today",
    "7 days",
    "Last 30 days",
    "All time",
    "$0.00",
    "$99.00",
    "$250.00",
    "$1,000.00",
    "12 sales",
    "All payments",
  ])
    expect(html).toContain(label);
});
