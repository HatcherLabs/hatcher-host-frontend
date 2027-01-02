import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { costCsv, matches, Receipts } from "./Insights";
import { Growth, Inference, Navigation, rollup } from "./Operations";

const rows = [
  {
    day: "2027-01-01",
    category: "Agents",
    calls: 2,
    checked: 2,
    shortfalls: 1,
    missing: 0,
    credits: 20,
    paid: 0.02,
    tariff: 0.04,
    comparablePaid: 0.02,
  },
  {
    day: "2027-01-01",
    category: "Video",
    calls: 8,
    checked: 0,
    shortfalls: 0,
    missing: 8,
    credits: 11000,
    paid: 0,
    tariff: 0,
    comparablePaid: 0,
  },
];
it("keeps missing receipts out of comparisons while preserving credit totals", () => {
  expect(rollup(rows)).toMatchObject({
    calls: 10,
    checked: 2,
    shortfalls: 1,
    credits: 11020,
    missing: 8,
    paid: 0.02,
  });
  const html = renderToStaticMarkup(<Inference rows={rows} />);
  expect(html).toContain("50.0% on matched calls");
  expect(html).toContain("8 missing receipts");
  expect(html).not.toContain("$0.000000");
});
it("distinguishes an unavailable report from an empty period", () => {
  expect(renderToStaticMarkup(<Inference rows={null} />)).toContain(
    "unavailable",
  );
  expect(renderToStaticMarkup(<Inference rows={[]} />)).toContain(
    "No inference events",
  );
});
it("exposes all sections and a mobile selector", () => {
  const html = renderToStaticMarkup(
    <Navigation current="costs" jump={() => {}} open={2} />,
  );
  expect(html).toContain('aria-current="page"');
  expect(html).toContain('value="costs"');
  expect(html.match(/<button/g)).toHaveLength(10);
});

it("keeps missing receipts distinct from paid calls and respects UTC day boundaries", () => {
  const html = renderToStaticMarkup(
    <Receipts
      day="2027-01-01"
      rows={[
        { ...rows[0], paid: 7.3602, calls: 9, reconciled: 9, staking: 26 },
        { ...rows[0], day: "2026-12-31", calls: 1, missing: 1, paid: 0 },
      ]}
    />,
  );
  expect(html).toContain("$7.360200");
  expect(html).toContain("0/1 calls");
  expect(html).toContain("9/9 calls");
  expect(html).not.toContain("$0.000000");
  expect(html).toContain("Last check unavailable");
});

it("filters loaded rows with literal, case-insensitive queries", () => {
  expect(matches(" Host. ", null, "HOST.example")).toBe(true);
  expect(matches(".*", undefined, "host.example")).toBe(false);
  expect(matches(" ", null)).toBe(true);
});

it("exports only aggregate fields without replacing unknown spend with zero", () => {
  const csv = costCsv([
    {
      ...rows[0],
      category: "=Video",
      calls: 1,
      missing: 1,
      paid: 0,
      tariff: 0,
    },
  ]);
  expect(csv.split("\r\n")[1]).toBe("2027-01-01,Video,1,0,1,,,,,20,,2,1");
});

it("shows rolling user and agent counts separately and distinguishes zero from unavailable", () => {
  const html = renderToStaticMarkup(<Growth users={17} agents={0} />);
  expect(html).toMatch(/New users.*>17<.*New agents.*>0</);
  expect(html.match(/Last 24 hours/g)).toHaveLength(2);
  expect(renderToStaticMarkup(<Growth />)).toContain("Unavailable");
});
