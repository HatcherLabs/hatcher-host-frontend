import React, { useState } from "react";
import { api } from "@/lib/api";
import type { VeniceBillingStatus } from "@/lib/api/types";

const money = (value: number) =>
  (value < 0 ? "−" : "") +
  "$" +
  Math.abs(value)
    .toFixed(9)
    .replace(/0{1,7}$/, "");
export default function VeniceBilling({
  status,
  onReviewed,
}: {
  status?: VeniceBillingStatus | null;
  onReviewed: (billing: VeniceBillingStatus) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const r = status?.report;
  async function review() {
    if (!status?.reportId || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api.adminReviewVeniceBilling(status.reportId);
      if (result.success) onReviewed(result.data);
      else setError(result.error || "Could not save this review.");
    } catch {
      setError("Could not save this review. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const overdue =
    !r ||
    status?.failed ||
    r.day < new Date(Date.now() - 27 * 3600000).toISOString().slice(0, 10);
  return (
    <section
      aria-label="Venice cost reconciliation"
      className="card glass-noise p-4 sm:p-5 space-y-3 text-sm"
    >
      <h2 className="font-semibold">
        Venice cost reconciliation {r && " · " + r.day + " UTC"}
      </h2>
      {overdue && (
        <p role="alert" className="text-amber-400 [.light_&]:text-orange-700">
          Daily check unavailable or overdue.{" "}
          {r && "Showing the last successful report."}
        </p>
      )}
      {r && (
        <>
          {r.alert && status?.reviewedAt ? (
            <p role="status" className="font-medium">
              Reviewed {status.reviewedAt.slice(0, 16).replace("T", " ")} UTC · Venice minus Hatcher {money(r.delta)}
            </p>
          ) : r.alert ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p role="alert" className="font-semibold text-red-400 [.light_&]:text-red-700">
                Review required · Venice minus Hatcher {money(r.delta)}
              </p>
              {!overdue && status?.reportId && (
                <button type="button" disabled={busy} onClick={review}
                  className="rounded-lg border border-current px-3 py-2 text-sm font-medium hover:bg-white/10 focus-visible:outline focus-visible:outline-2 disabled:opacity-60">
                  {busy ? "Saving…" : "Mark as reviewed"}
                </button>
              )}
            </div>
          ) : (
            !overdue && <p>Costs match within provider rounding.</p>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="grid gap-2 sm:grid-cols-2 tabular-nums">
            <div>
              Venice {money(r.venice)}
              <p className="text-xs">
                Bundled {money(r.bundled)} · USD {money(r.usd)} · DIEM
                equivalent {money(r.diem)}
              </p>
            </div>
            <div>
              Hatcher {money(r.hatcher)}
              <p className="text-xs">Provider cost before credit markup</p>
            </div>
          </div>
          <p>
            {r.matched} requests matched by ID · {r.mismatched} cost differences
            beyond rounding · Net difference {money(r.matchedDelta)}
          </p>
          {!!r.inferredImages && (
            <p className="text-xs">
              {r.inferredImages} additional images ({money(r.inferredImageUsd ?? 0)}) matched by model, cost and timing only. Ambiguous matches remain open.
            </p>
          )}
          {!!(r.providerOnly || r.missingIdRows || r.localOnly) && (
            <div className="text-xs space-y-1">
              <p>
                Venice only · {r.providerOnly} request IDs (
                {money(r.providerOnlyUsd)})
              </p>
              <p>
                Venice without an ID · {r.missingIdRows} billing lines (
                {money(r.missingIdUsd)})
              </p>
              <p>
                Hatcher only · {r.localOnly} cost events (
                {money(r.localOnlyUsd)})
              </p>
              <p>
                Missing IDs or timing across midnight can leave entries
                unmatched. Marking a report as reviewed does not change charges or balances.
              </p>
            </div>
          )}
          <p className="text-xs text-[var(--text-muted)]">
            Hatcher inference key · Last successful check{" "}
            {r.checkedAt.slice(0, 16).replace("T", " ")} UTC · Daily at 02:15
            UTC
          </p>
        </>
      )}
    </section>
  );
}
