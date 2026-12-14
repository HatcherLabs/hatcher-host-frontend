import { expect, it } from "vitest";
import { bucketHistory } from "../app/[locale]/usage/UsageHistory";
const history = ["2026-03-29", "2026-03-30", "2026-03-31", "2026-04-01"].map((date, i) => ({
  date,
  users: i + 1,
  newUsers: 1,
  totalTokens: 3,
  inputTokens: 2,
  outputTokens: 1,
}));
it("sums usage and registrations but takes the last cumulative user count", () => {
  expect(bucketHistory(history, "Monthly")).toMatchObject([
    { date: "2026-03-01", users: 3, newUsers: 3, totalTokens: 9 },
    { date: "2026-04-01", users: 4, newUsers: 1, totalTokens: 3 },
  ]);
  expect(bucketHistory(history, "Weekly")).toMatchObject([
    { date: "2026-03-23", users: 1 },
    { date: "2026-03-30", users: 4, newUsers: 3, totalTokens: 9 },
  ]);
});
