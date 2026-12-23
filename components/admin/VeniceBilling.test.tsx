import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import VeniceBilling from "./VeniceBilling";
import { operatorMediaScope, mediaPermissions } from "../../lib/operator-media";
it("shows missing data and an actual discrepancy independently", () => {
  const report = {
    day: "2026-12-21",
    checkedAt: "2026-12-22T02:15:00Z",
    alert: true,
    venice: 3,
    hatcher: 2,
    delta: 1,
    matched: 2,
    inferredImages: 1,
    inferredImageUsd: 0.05,
    mismatched: 0,
    matchedDelta: 0,
    providerOnly: 0,
    providerOnlyUsd: 0,
    localOnly: 0,
    localOnlyUsd: 0,
    missingIdRows: 1,
    missingIdUsd: 1,
    bundled: 3,
    usd: 0,
    diem: 0,
  };
  const html = renderToStaticMarkup(
    <VeniceBilling onReviewed={() => {}} status={{ report, failed: true }} />,
  );
  expect(html).toContain("Review required");
  expect(html).toContain("additional images ($0.05)");
  expect(html).toContain("without an ID");
  expect(html).toContain("last successful report");
  expect(html).toContain("$1.00");
  expect(renderToStaticMarkup(<VeniceBilling onReviewed={() => {}} />)).not.toContain("Costs match");
});
it("separates chat creation from paid actions and permissions", () => {
  expect(operatorMediaScope("hatcher_create_conversation")).toBe(
    "conversation",
  );
  expect(mediaPermissions.conversation.models).toBeNull();
  expect(operatorMediaScope("hatcher_send_conversation_message")).toBeNull();
  for (const kind of ["audio", "speech", "dialogue"])
    expect(operatorMediaScope("hatcher_generate_media", kind)).toBe(
      kind === "audio" ? "music" : kind,
    );
});
