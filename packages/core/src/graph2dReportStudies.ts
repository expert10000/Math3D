import type { Graph2DDocument } from "./graph2dDocument";
import { previewGraph2DParameterValues } from "./graph2dParameters";
import type { GraphReportOperation, GraphReportResult, GraphReportSettings } from "./graph2dReportWorkspace";

type Compute = (doc: Graph2DDocument, id: string, operation: GraphReportOperation, settings: GraphReportSettings) => GraphReportResult;
/** Studies reuse the reviewed measurement kernels. The total requested kernel allowance is bounded. */
export function computeGraphReportStudy(doc: Graph2DDocument, result: GraphReportResult, compute: Compute): void {
  const s = result.settings, metric = s.sweepMetric ?? "integral", object = doc.source.objects.find(o => o.id === result.objectId)!;
  result.method = result.operation === "convergence" ? `budget refinement of ${metric}` : `two-parameter grid of ${metric}`;
  result.warnings.push(`Source ${object.label}; document r${doc.identity.revision}, ${doc.identity.structuralHash}. Requested domain [${s.min}, ${s.max}]; each kernel intersects authored bounds.`,
    `Declared units: x ${doc.display.axes.axisLabels?.xUnit || "unspecified"}; y ${doc.display.axes.axisLabels?.yUnit || "unspecified"}. No unit conversion is inferred.`,
    "Finite numerical study. Successive differences and estimated errors are not certified uncertainty bounds. Stable zero candidate counts do not prove completeness.");
  if (object.kind !== "explicit-cartesian") { result.warnings.push("These studies require an explicit y(x) function."); return; }
  const measure = (frame: Graph2DDocument, budget: number) => {
    const r = compute(frame, object.id, metric === "zero-count" ? "critical" : metric, { ...s, maxEvaluations: budget });
    const value = metric === "zero-count" ? r.status === "unsupported" ? null : r.rows.filter(row => row[0] === "zero").length : r.rows[0]?.[0];
    const error = metric === "zero-count" ? null : r.rows[0]?.[1];
    return { value: typeof value === "number" && Number.isFinite(value) ? value : null,
      error: typeof error === "number" && Number.isFinite(error) ? error : null, status: r.status,
      reason: r.warnings.filter(w => !/^Source |^Effective interval|^Floating-point/.test(w)).join(" ").slice(0, 1600) };
  };
  result.status = "complete";
  if (result.operation === "convergence") {
    result.warnings.push("Stabilization requires two successive complete refinements with absolute difference <= tolerance × max(1, |value|), and the available kernel error estimate within that threshold. Missing estimates are not inferred.");
    // Geometric refinement, sum <= the chosen total allowance; distinct levels only.
    const levels = s.refinementLevels ?? 4, base = Math.floor(s.maxEvaluations / (2 ** levels - 1));
    if (base < 32) { result.status = "unsupported"; result.warnings.push("Raise total budget or reduce refinement levels: at least 32 evaluations per level are needed."); return; }
    result.columns = ["Budget", metric, "Kernel error estimate", "Successive difference", "Assessment", "Kernel status", "Diagnostics"];
    let previous: number | null = null, previousComplete = false, stableSteps = 0;
    for (let i = 0; i < levels; i++) {
      const budget = base * 2 ** i, a = measure(doc, budget);
      const delta = previousComplete && a.status === "complete" && previous !== null && a.value !== null ? Math.abs(a.value - previous) : null;
      const stable = delta !== null && delta <= s.tolerance * Math.max(1, Math.abs(a.value!)) && (a.error === null || a.error <= s.tolerance * Math.max(1, Math.abs(a.value!)));
      stableSteps = stable ? stableSteps + 1 : 0;
      const assessment = a.status !== "complete" || a.value === null ? "unresolved" : delta === null ? "baseline" : stableSteps >= 2 ? "stabilized at sampled budgets" : stable ? "one stable step" : "not stabilized";
      result.rows.push([budget, a.value, a.error, delta, assessment, a.status, a.reason]);
      if (a.status !== "complete" || a.value === null) result.status = "incomplete";
      previous = a.value; previousComplete = a.status === "complete";
    }
    if (stableSteps < 2) { result.status = "incomplete"; result.warnings.push("Not stabilized over two successive complete refinements. Increase budget, narrow the domain or inspect discontinuities."); }
    result.targets = result.rows.map(() => ({ label: "Refinement domain", objectId: object.id, interval: { min: s.min, max: s.max } }));
  } else {
    const p = doc.source.variables.find(v => v.name === s.parameter), q = doc.source.variables.find(v => v.name === s.parameter2);
    const n = s.mapSize ?? 5, lo = s.parameter2Min ?? -1, hi = s.parameter2Max ?? 1, budget = Math.floor(s.maxEvaluations / (n * n));
    if (!p?.control || !q?.control || p.name === q.name || s.parameterMin < p.control.min || s.parameterMax > p.control.max || lo < q.control.min || hi > q.control.max || budget < 32) {
      result.status = "unsupported"; result.warnings.push("Choose two distinct saved control parameters with ranges inside their controls, and at least 32 evaluations per cell. Reduce map size or raise budget."); return;
    }
    result.columns = [p.name, q.name, metric, "Estimated error", "Status", "Evaluations allowed", "Diagnostics"];
    result.warnings.push(`Grid ${n} × ${n}; ${budget} evaluations allowed per cell, total <= ${s.maxEvaluations}. Horizontal ${p.name} (${p.control.unit || "unit unspecified"}); vertical ${q.name} (${q.control.unit || "unit unspecified"}). No interpolation across cells. Cell details retain parameter overrides; the plot source is unchanged.`);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = s.parameterMin + (s.parameterMax - s.parameterMin) * i / (n - 1), b = lo + (hi - lo) * j / (n - 1);
      let m: ReturnType<typeof measure>;
      try { m = measure(previewGraph2DParameterValues(doc, { [p.name]: a, [q.name]: b }), budget); }
      catch (error) { m = { value: null, error: null, status: "incomplete", reason: String(error).slice(0, 1600) }; }
      result.rows.push([a, b, m.value, m.error, m.status, budget, m.reason]);
      if (m.status !== "complete" || m.value === null) result.status = "incomplete";
    }
  }
}

export function graphReportRevisionChanges(before: readonly GraphReportResult[], after: readonly GraphReportResult[]): string[] {
  const changes: string[] = [];
  for (const result of after) {
    const old = before.find(r => r.objectId === result.objectId && r.operation === result.operation);
    if (!old) { changes.push(`${result.label}: new operation.`); continue; }
    const sameSettings = JSON.stringify(old.settings) === JSON.stringify(result.settings);
    changes.push(`${result.label}: ${old.status} → ${result.status}; ${old.rows.length} → ${result.rows.length} rows; ${sameSettings ? JSON.stringify(old.rows) === JSON.stringify(result.rows) ? "values unchanged" : "values changed (inspect both revisions)" : "settings changed; values are not directly comparable"}.`);
    if (sameSettings && JSON.stringify(old.columns) === JSON.stringify(result.columns)) {
      let shown = 0;
      result.rows.forEach((row, i) => row.forEach((value, j) => {
        const previous = old.rows[i]?.[j];
        if (shown >= 4 || typeof value !== "number" || typeof previous !== "number" || value === previous) return;
        changes.push(`${result.label}, row ${i + 1}, ${result.columns[j]}: ${previous.toPrecision(8)} → ${value.toPrecision(8)} (difference ${(value - previous).toPrecision(6)}). Row order retained; candidate correspondence is not certified.`); shown++;
      }));
    }
  }
  for (const old of before) if (!after.some(r => r.objectId === old.objectId && r.operation === old.operation)) changes.push(`${old.label}: absent in this revision.`);
  return changes.slice(0, 96);
}
