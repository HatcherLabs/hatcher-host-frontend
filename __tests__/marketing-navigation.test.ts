import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  FOOTER_COLUMNS,
  NAV_GROUPS,
  PRIMARY_NAV_LINKS,
} from "@/components/marketing/v3/links";

describe("marketing navigation", () => {
  it("links to the open source catalog from resources and the footer", () => {
    expect(NAV_GROUPS.find(group => group.key === "resources")?.items.some(item => item.href === "/opensource")).toBe(true);
    expect(FOOTER_COLUMNS.some(group => group.items.some(item => item.href === "/opensource"))).toBe(true);
  });

  it("promotes pricing to the primary menu instead of a submenu", () => {
    expect(PRIMARY_NAV_LINKS).toContainEqual({
      key: "pricing",
      labelKey: "pricing",
      href: "/pricing",
    });
    expect(
      NAV_GROUPS.flatMap((group) => group.items).map((item) => item.key),
    ).not.toContain("pricing");
  });

  it("renders the primary links in both desktop and mobile navigation", () => {
    for (const file of [
      "components/marketing/v3/Nav.tsx",
      "components/marketing/v3/NavDrawer.tsx",
    ]) {
      const source = readFileSync(resolve(process.cwd(), file), "utf8");
      expect(source, file).toContain("PRIMARY_NAV_LINKS.map");
    }
  });

  it("keeps the retired trader directory out of navigation and the footer", () => {
    expect(
      NAV_GROUPS.flatMap((group) => group.items).some((item) => item.href === "/traders"),
    ).toBe(false);
    expect(
      FOOTER_COLUMNS.some((column) =>
        column.items.some((item) => item.href === "/traders"),
      ),
    ).toBe(false);
  });

  it("links the public tutorial library from resources navigation and the footer", () => {
    expect(
      NAV_GROUPS.find((group) => group.key === "resources")?.items,
    ).toContainEqual(
      expect.objectContaining({ key: "tutorials", href: "/tutorials" }),
    );
    expect(
      FOOTER_COLUMNS.some((column) =>
        column.items.some((item) => item.href === "/tutorials"),
      ),
    ).toBe(true);
  });

  it("consolidates public token surfaces behind one Token navigation entry", () => {
    const navItems = NAV_GROUPS.flatMap((group) => group.items);
    expect(navItems).toContainEqual(expect.objectContaining({ key: "token", href: "/token" }));
    expect(navItems).not.toContainEqual(expect.objectContaining({ key: "staking" }));
    const tokenFooterCount = FOOTER_COLUMNS.reduce(
      (count, column) => count + column.items.filter((item) => item.href === "/token").length,
      0,
    );
    expect(tokenFooterCount).toBe(1);
    expect(FOOTER_COLUMNS.some((column) => column.items.some((item) => item.href === "/staking"))).toBe(false);

    for (const file of ["components/marketing/v3/Nav.tsx", "components/marketing/v3/NavDrawer.tsx"]) {
      const source = readFileSync(resolve(process.cwd(), file), "utf8");
      expect(source, file).not.toContain("HatcherMarketStatus");
    }
  });
});
