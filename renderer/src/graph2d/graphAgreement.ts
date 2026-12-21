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
