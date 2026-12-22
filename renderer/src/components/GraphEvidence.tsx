import {
  graphAgreement,
  projectionComparison,
} from "../graph2d/graphAgreement";
import { useMemo, type ReactNode } from "react";
import type { GraphReport, GraphRow } from "../kernel/graphExecution";
export function GraphEvidence({
  report,
  stale,
  actions,
}: {
  report: GraphReport;
  stale: boolean;
  actions?: (row: GraphRow) => ReactNode;
}) {
  const { intent, source, rows } = report;
  const sample = useMemo(
    () => (stale ? null : projectionComparison(report)),
    [report, stale],
  );
  return (
    <div className="calc-evidence" data-testid="graph-evidence">
      <strong>
        {stale ? "Stale · refresh from source" : "Exact analysis"} ·{" "}
        {intent.calculation}
      </strong>
      <div>
        Real x ∈ [{intent.input.lo}, {intent.input.hi}] · revision{" "}
        {source.revision}
      </div>
      {!stale && rows.length > 1 && (
        <p>
          {graphAgreement(report)} ·{" "}
          {rows.filter((r) => r.result && !r.imported).length}/
          {rows.filter((r) => !r.imported).length} live checks proven
          <br />
          {sample}
        </p>
      )}
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              <th>Engine</th>
              <th>Exact result</th>
              <th>Verification</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>
                  {r.provider} {r.version} {r.imported ? "(imported)" : ""}
                  <br />
                  {r.jobId && r.elapsedMs + " ms"}
                </td>
                <td>
                  <code>{r.result?.value ?? "—"}</code>
                  {r.result && intent.request.method === "integrate" && (
                    <div>Primitive · {r.result.expression}</div>
                  )}
                  {!stale && r.result && actions?.(r)}
                </td>
                <td>
                  {r.check.status} · {r.check.detail}
                  {r.fallback && <div>Fallback · {r.fallback}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details>
        <summary>Source and jobs</summary>
        <code style={{ overflowWrap: "anywhere" }}>
          {source.documentId} · {source.structuralHash} · generation{" "}
          {source.generation} · {intent.key}
        </code>
        {rows.map((r, i) => (
          <div key={i}>
            {r.provider} · {r.jobId ?? "No accepted job"}
          </div>
        ))}
      </details>
    </div>
  );
}
