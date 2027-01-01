import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Inference, Navigation, rollup } from "./Operations";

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
