import type { Graph2DDocument } from "./graph2dDocument";
import type { Graph2DPublicationTable } from "./graph2dPublication";
import { graphReportResultCurrent, type GraphReportResult, type GraphReportSettings, type GraphReportTarget } from "./graph2dReportWorkspace";
import { structuralHash } from "./documentIdentity";

/** Promote checked workspace analyses to readable cards while retaining their original provenance. */
export function graphReportWorkspaceResults(document: Graph2DDocument, tables: readonly Graph2DPublicationTable[], settings: GraphReportSettings): GraphReportResult[] {
  return tables.filter(t => {
    const source = t.publication.provenance.source;
    return graphReportResultCurrent(document, { source: { ...document.identity, id: source.documentId, revision: source.revision, structuralHash: source.structuralHash } });
  }).slice(0, 32).map(table => {
    const p = table.publication, parameters = p.provenance.operation.parameters as Record<string, unknown>;
    const objectId = String(parameters.objectId ?? parameters.firstObjectId ?? table.rows.find(row => row[0] === "objectId")?.[1] ?? "");
    const object = document.source.objects.find(o => o.id === objectId), originalStatus = String((p.summary as Record<string, unknown>).status ?? "");
    const value = (path: string) => table.rows.find(row => row[0] === path)?.[1] ?? null;
    const numeric = (path: string) => { const n = value(path); return typeof n === "number" && Number.isFinite(n) ? n : null; };
    const type = p.provenance.operation.type;
    let label = type.replace(/^graph2d\./, "").replace(/[.-]/g, " "), columns = [...table.columns], rows = table.rows.slice(0, 256).map(row => [...row]);
    let targets: GraphReportTarget[] = [];
    const target = (label: string, x: number | null, y: number | null, min?: number | null, max?: number | null): GraphReportTarget => ({ label, objectId,
      ...(x !== null && y !== null ? { point: { x, y } } : { interval: min !== undefined && min !== null && max !== undefined && max !== null && min < max ? { min, max } :
        object && "domain" in object ? { min: object.domain.min, max: object.domain.max } : { min: document.display.viewport.xMin, max: document.display.viewport.xMax } }) });
    if (columns[0] === "Field" && columns[1] === "Value") {
      if (/critical|intersection/.test(type)) {
        const indices = [...new Set(table.rows.flatMap(row => { const match = /^candidates\[(\d+)\]\.x$/.exec(String(row[0])); return match ? [Number(match[1])] : []; }))];
        const pair = type.includes("intersection");
        columns = [pair ? "Classification" : "Kind", "x", "y", "Residual", "Quality"];
        rows = indices.map(i => [value(`candidates[${i}].${pair ? "classification" : "kind"}`), value(`candidates[${i}].x`), value(`candidates[${i}].y`), value(`candidates[${i}].residual`), value(`candidates[${i}].quality`)]);
        targets = indices.map(i => target(`Candidate ${i + 1}`, numeric(`candidates[${i}].x`), numeric(`candidates[${i}].y`)));
      } else if (type.includes("interval")) {
        const indices = [...new Set(table.rows.flatMap(row => { const match = /^partitions\[(\d+)\]\.min$/.exec(String(row[0])); return match ? [Number(match[1])] : []; }))];
        columns = ["From", "To", "Monotonicity", "Concavity", "Confidence"];
        rows = indices.map(i => ["min", "max", "monotonicity", "concavity", "confidence"].map(key => value(`partitions[${i}].${key}`)));
        targets = indices.map(i => target(`Interval ${i + 1}`, null, null, numeric(`partitions[${i}].min`), numeric(`partitions[${i}].max`)));
      } else if (type.includes("differential")) {
        columns = ["x", "y", "Slope / speed", "Curvature", "Tangent", "Normal", "State"];
        rows = [[numeric("point.x"), numeric("point.y"), value("slope") ?? value("speed"), value("curvature"), value("tangent.equation") ?? value("tangent"), value("normal.equation") ?? value("normal"), value("state")]];
        targets = [target("Differential observation", numeric("point.x"), numeric("point.y"))];
      } else if (type === "graph2d.derivative") {
        columns = ["Order", "x", "Value", "Formula", "Method", "Estimated error"];
        rows = [[value("order"), value("x"), value("value"), value("formula"), value("method"), value("errorEstimate")]];
        targets = [target(`Derivative at x=${value("x")}`, null, null)];
      } else if (/integral|arc-length|polar-measurement/.test(type)) {
        columns = ["Value", "Estimated error", "Status", "Evaluations"];
        rows = [[value("value"), value("errorEstimate"), value("status"), value("evaluations")]];
        targets = [target("Measured interval", null, null, numeric("interval.min"), numeric("interval.max"))];
      } else {
        rows = rows.filter(row => !/^(?:source\.|resultId$|objectId$|probeGeneration$|overlays|diagnostics|summary\.datasetChecksum)/.test(String(row[0])))
          .map(row => [String(row[0]).replace(/^summary\./, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\[(\d+)\]/g, " $1").replace(/\./g, " · "), row[1]!]);
      }
    } else if (columns.includes("Residual")) label += " · residuals";
    else if (columns.includes("Fitted y")) label += " · fitted curve";
    if (!targets.length && object) targets = rows.map(row => {
      const xColumn = columns.indexOf("x"), yColumn = columns.indexOf("Observed y");
      return target(`${object.label} · ${String(row[0])}`, xColumn >= 0 && typeof row[xColumn] === "number" ? row[xColumn] as number : null,
        yColumn >= 0 && typeof row[yColumn] === "number" ? row[yColumn] as number : null);
    });
    const unsupported = ["unsupported", "failed", "cancelled"].includes(p.status);
    return { id: `workspace-${structuralHash({ result: p.resultId, columns: table.columns, rows: table.rows }).slice(7)}`,
      source: { ...document.identity }, objectId, label: `${object?.label ?? "Scene"} · ${label}`, operation: "workspace",
      status: unsupported ? "unsupported" : ["incomplete", "partial", "unresolved", "unavailable"].includes(originalStatus) ? "incomplete" : "complete", method: p.provenance.operation.algorithm,
      settings: { ...settings }, warnings: [...p.warnings, ...p.diagnostics.map(d => d.message),
        "Existing workspace evidence; its original kernel settings and status are retained in provenance. Report compute controls do not relabel or recompute these values.",
        ...(table.rows.length > 256 ? ["Large tables are projected to bounded report rows; original workspace analysis is unchanged."] : [])],
      columns, rows: unsupported ? [] : rows, targets: unsupported ? [] : targets, segments: [], publication: table };
  });
}
