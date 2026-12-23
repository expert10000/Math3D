import type { AdvancedGeometryReport, MeshGeometryReport, PredicateEvidence } from "@math3d/core";

export type DiagnosticReport = MeshGeometryReport | AdvancedGeometryReport;
export type SearchStrategy = "legacy" | AdvancedGeometryReport["strategy"];

export function retainedPairs(report: AdvancedGeometryReport) {
  // Issue and candidate caps are independent. Retain issue IDs even if the
  // general candidate list filled up earlier in the traversal.
  return new Map([...report.pairs, ...report.issues].map((p) => [p.id, p] as const));
}

export function predicateStatus(p: PredicateEvidence) {
  return p.filtered === null ? "unresolved" : p.filtered === p.exact ? "agrees" : "disagrees";
}

export function candidateDistribution(report: AdvancedGeometryReport) {
  const counts = report.components.map((c) => ({ id: c.id, observed: 0, unresolved: c.counts.unresolved }));
  for (const p of report.pairs) {
    counts[p.componentA].observed++;
    if (p.componentB !== p.componentA) counts[p.componentB].observed++;
  }
  return counts;
}

export function supportsRelationSnapshot(r: AdvancedGeometryReport) {
  return (
    r.containment &&
    r.complete &&
    !r.truncated &&
    !r.relationsTruncated &&
    r.components.length > 1 &&
    r.relations.length === r.components.length * (r.components.length - 1) &&
    r.relations.every((p) => p.status !== "ambiguous") &&
    !r.counts.unresolved
  );
}

export function diagnosticCsv(r: AdvancedGeometryReport) {
  const columns = [
    "record",
    "method",
    "mesh_checksum",
    "strategy",
    "budget",
    "tolerance",
    "complete",
    "unvisited",
    "visited_nodes",
    "pruned",
    "candidate_pairs",
    "pair_list_capped",
    "predicate_method",
    "predicate_list_capped",
    "probe_method",
    "containment",
    "relation_list_capped",
    "id",
    "source",
    "target",
    "status",
    "reason",
    "x",
    "y",
    "z",
    "ray_hits",
  ];
  const meta = [
    r.method,
    r.meshChecksum,
    r.strategy,
    r.budget,
    r.tolerance,
    r.complete,
    r.unvisitedPairs,
    r.visitedNodes,
    r.pruned,
    r.candidatePairs,
    r.pairsTruncated,
    r.predicateMethod,
    r.predicatesTruncated,
    r.probeMethod,
    r.containment,
    r.relationsTruncated,
  ];
  const rows = [
    ["strategy", ...meta, "", "", "", r.complete ? "complete" : "partial", "", "", "", "", ""],
    ...r.relations.map((p) => [
      "relation",
      ...meta,
      p.id,
      p.source,
      p.target,
      p.status,
      p.reason,
      ...(p.probe ?? ["", "", ""]),
      p.intersections ?? "",
    ]),
    ...r.predicates.map((p) => [
      "predicate",
      ...meta,
      p.id,
      p.pairId,
      p.kind,
      predicateStatus(p),
      "filtered=" + (p.filtered ?? "unknown") + " exact=" + p.exact,
      "",
      "",
      "",
      "",
    ]),
  ];
  const quote = (x: unknown) =>
    /[",\r\n]/.test(String(x)) ? '"' + String(x).replaceAll('"', '""') + '"' : String(x);
  return [columns, ...rows].map((row) => row.map(quote).join(",")).join("\r\n") + "\r\n";
}

export function insideSnapshot(r: AdvancedGeometryReport) {
  if (!supportsRelationSnapshot(r)) throw Error("Incomplete or ambiguous containment evidence");
  const rows = r.relations
    .filter((p) => p.status === "inside")
    .map((p,i) => ({ x: p.source, y: p.target, id: "row_" + (i+1) }));
  if (!rows.length) throw Error("No measured inside relations");
  return rows;
}
