// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { FoundersOffer } from "./FoundersOffer";

vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ isAuthenticated: true }) }));
vi.mock("@/i18n/routing", () => ({ Link: "a" }));
vi.mock("@/lib/api", () => ({
  api: { getTiersCatalog: async () => ({
    success: true,
    data: { foundersAnnual: { availability: "limited", endsAt: "2027-01-16T00:00:00.000Z" } },
  }) },
}));

it("shows the last eligible UTC minute and removes the pass at the catalog cutoff", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-01-15T23:59:59Z"));
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    await act(async () => root.render(<FoundersOffer />));
    expect(host.textContent).toMatch(/Jan 15, 2027.*23:59 UTC or when sold out/);
    expect(host.textContent).toContain("Limited spots");
    expect(host.querySelector("a")?.getAttribute("href")).toBe("/dashboard/billing?tier=founders_annual&period=annual");
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(host.textContent).toBe("");
  } finally {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
