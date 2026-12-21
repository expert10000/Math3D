import {
  compileMathematicalNumericExpression,
  parseMathematicalExpression,
} from "@math3d/core";
import type { GraphReport } from "../kernel/graphExecution";
export function graphAgreement(report: GraphReport) {
  const runs = report.rows.filter((r) => !r.imported);
  const proven = runs.filter((r) => r.check.status === "proven" && r.result);
  const count = new Set(proven.map((r) => r.provider)).size;
  if (runs.some((r) => r.check.status === "discrepant"))
    return "Discrepancy · independent verification failed";
  if (count < 2 || new Set(proven.map((r) => r.jobId)).size < 2)
    return "No independent live comparison";
  // Both products are verified in Q[x]. Matching factor order is unnecessary.
  const rule =
    report.intent.request.method === "factor"
      ? "product reconstruction"
      : "exact coefficient verification";
  return (
    "Exact agreement by " +
    rule +
    " · " +
    count +
    " engines · residual 0 · tolerance 0"
  );
}

// Sample the expressions that will actually be rendered. This is an additional
// numeric diagnostic, never a replacement for the exact provider checks.
export function projectionComparison(report: GraphReport) {
  const rows = report.rows.filter(
    (r) => !r.imported && r.result && r.check.status === "proven",
  );
  if (new Set(rows.map((r) => r.provider)).size < 2) return null;
  const { min, max } = report.intent.input.draft.domain;
  const tolerance = 1e-9;
  const samples = 17;
  let residual = 0,
    coverage = 0;
  try {
    const plans = rows.map((row) => {
      const parsed = parseMathematicalExpression(row.result!.expression, [
        { id: "x", name: "x" },
      ]);
      if (!parsed.ok) throw Error("Unsupported projection");
      return compileMathematicalNumericExpression(parsed.ast);
    });
    const seen = new Set<number>();
    for (let i = 0; i < samples; i++) {
      const x =
        i === samples - 1 ? max : min + (max - min) * (i / (samples - 1));
      if (seen.has(x) || x < min || x > max) continue;
      seen.add(x);
      const values = plans.map((p) => p.evaluate({ x }).value);
      if (
        !values.every(
          (v): v is number => typeof v === "number" && Number.isFinite(v),
        )
      )
        continue;
      coverage++;
      for (const y of values)
        residual = Math.max(
          residual,
          Math.abs(y - values[0]) /
            Math.max(1, Math.abs(y), Math.abs(values[0])),
        );
    }
  } catch {
    return "Numerical projection unavailable";
  }
  const state =
    residual > tolerance
      ? "Discrepancy"
      : coverage !== samples
        ? "Incomplete coverage"
        : "Numerical agreement";
  return (
    state +
    " · " +
    coverage +
    "/" +
    samples +
    " projected samples · scaled residual " +
    (coverage ? residual.toExponential(2) : "unknown") +
    " · tolerance " +
    tolerance
  );
}
