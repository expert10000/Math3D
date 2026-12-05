import type { MeshAnalysisMeshIdentity, MeshAnalysisResult, MeshAnalysisResultStore } from "./analysisResultStore";
import { qualifyMeshAnalysisResult } from "./meshResultQualification";
import { createResultPublication } from "../results/resultPublication";
import { MESH_TRIANGLE_QUALITY_DEFINITIONS, type MeshQualityReport } from "./meshQualityReport";
import type { MeshDifferentialGeometryResult } from "./meshDifferentialGeometry";
import type { MeshFieldCalculusResult } from "./meshSurfaceFieldCalculus";

export const meshReportLabel = (kind: string) => ({ curvature: "Differential geometry", quality: "Mesh quality",
  diagnostics: "Topology and validation", geodesic: "Geodesic path", normals: "Surface normals",
  "principal-directions": "Principal directions", "field-calculus": "Surface field calculus",
  "surface-features": "Surface features", "ridges-valleys": "Ridges and valleys" }[kind] ?? kind);
export type MeshReportRow = { quantity: string; value: string | number | boolean | null; unit: string };
export type MeshReportDistribution = { quantity: string; unit: string; count: number; excluded: number;
  min: number | null; mean: number | null; max: number | null; std: number | null;
  histogram: { min: number; max: number; count: number }[] };
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !ArrayBuffer.isView(value) && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
const words = (value: string) => value.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ");
export const meshReportValue = (value: unknown): string => value == null ? "Unavailable"
  : typeof value === "number" ? Number.isFinite(value) ? Number(value.toPrecision(7)).toString() : "Unavailable"
  : typeof value === "boolean" ? value ? "Yes" : "No" : String(value);

/** Bounded report summaries; raw geometry and per-entity arrays never enter an export. */
export function createMeshScientificReport(store: MeshAnalysisResultStore, mesh: MeshAnalysisMeshIdentity,
  result: MeshAnalysisResult, resultKey: string) {
  const qualification = qualifyMeshAnalysisResult({ store, mesh, result, kind: result.kind,
    variant: result.variant, parameters: result.parameters });
  const measurements: MeshReportRow[] = [];
  const distributions: MeshReportDistribution[] = [];
  const conventions: MeshReportRow[] = [];
  const warnings: string[] = [];
  const addPrimitives = (value: unknown, rows: MeshReportRow[], prefix = "") => {
    for (const [key, entry] of Object.entries(object(value))) {
      if (entry === null || ["number", "string", "boolean"].includes(typeof entry)) {
        rows.push({ quantity: prefix + words(key), value: entry as MeshReportRow["value"], unit:
          /count|pairs|faces|vertices|edges|loops|groups/i.test(key) ? "count"
          : /length|tolerance/i.test(key) ? "mesh units" : "—" });
      }
    }
  };
  // Linear, numerically stable summaries avoid sorting large imported meshes on the UI thread.
  const field = (quantity: string, values: ArrayLike<number> | undefined, unit: string,
    mask?: ArrayLike<number>, itemSize = 1) => {
    if (!values?.length) return;
    let count = 0, mean = 0, m2 = 0, min = Infinity, max = -Infinity;
    const total = Math.floor(values.length / itemSize);
    for (let i = 0; i < total; i++) {
      if (mask && !mask[i]) continue;
      const value = itemSize === 3 ? Math.hypot(values[i * 3], values[i * 3 + 1], values[i * 3 + 2]) : values[i];
      if (!Number.isFinite(value)) continue;
      count++; const delta = value - mean; mean += delta / count; m2 += delta * (value - mean);
      min = Math.min(min, value); max = Math.max(max, value);
    }
    const histogram = count ? Array.from({ length: max > min ? 12 : 1 }, (_, i) => ({
      min: min + (max - min) * i / 12, max: max > min ? min + (max - min) * (i + 1) / 12 : max, count: 0 })) : [];
    for (let i = 0; i < total && count; i++) {
      if (mask && !mask[i]) continue;
      const value = itemSize === 3 ? Math.hypot(values[i * 3], values[i * 3 + 1], values[i * 3 + 2]) : values[i];
      if (Number.isFinite(value)) histogram[max > min ? Math.min(11, Math.floor(12 * (value - min) / (max - min))) : 0].count++;
    }
    distributions.push({ quantity, unit, count, excluded: total - count, min: count ? min : null,
      mean: count ? mean : null, max: count ? max : null, std: count ? Math.sqrt(m2 / count) : null, histogram });
  };
  if (qualification.canUseCurrentValues) {
    const payload = object(result.payload);
    addPrimitives(payload.conventions, conventions);
    addPrimitives(payload.provenance, conventions);
    if (result.kind === "curvature") {
      const p = result.payload as MeshDifferentialGeometryResult;
      for (const [key, label, unit] of [["K", "Gaussian curvature K", "mesh units⁻²"], ["H", "Mean curvature H", "mesh units⁻¹"],
        ["k1", "Principal curvature k1", "mesh units⁻¹"], ["k2", "Principal curvature k2", "mesh units⁻¹"],
        ["shapeIndex", "Shape index", "dimensionless"], ["curvedness", "Curvedness", "mesh units⁻¹"]] as const)
        field(label, p[key], unit, p.validMask);
      addPrimitives(p.summary, measurements);
      warnings.push("Discrete curvature depends on triangulation, resolution and orientation. Identity residuals are internal consistency checks, not independent accuracy bounds.");
    } else if (result.kind === "quality") {
      const p = result.payload as MeshQualityReport;
      for (const definition of MESH_TRIANGLE_QUALITY_DEFINITIONS) {
        field(definition.label, p.fields?.face[definition.id], definition.unit, p.fields?.faceValidMask);
        conventions.push({ quantity: definition.label, value: definition.method, unit: definition.unit });
      }
      field("Edge length", p.fields?.edgeLength, "mesh units");
      field("Vertex valence", p.fields?.vertexValence, "count");
      field("Dihedral angle", p.fields?.dihedralAngleDeg, "degrees");
      addPrimitives(p.topology, measurements);
      warnings.push("Quality metrics describe the represented triangles; they do not certify a mesh for every solver or manufacturing process.");
    } else if (result.kind === "field-calculus") {
      const p = result.payload as MeshFieldCalculusResult;
      field(`${p.operator}${p.itemSize === 3 ? " magnitude" : ""}`, p.values,
        p.operator === "laplacian" ? "source units / mesh units²" : "source units / mesh units", p.validMask, p.itemSize);
      addPrimitives({ operator: p.operator, source: p.source, validCount: p.validCount }, measurements);
    } else if (result.kind === "normals" || result.kind === "principal-directions") {
      const p = payload as { values?: Float32Array; d1?: Float32Array; d2?: Float32Array; validMask?: Uint8Array };
      field("Normal magnitude", p.values, "dimensionless", p.validMask, 3);
      field("First principal direction magnitude", p.d1, "dimensionless", p.validMask, 3);
      field("Second principal direction magnitude", p.d2, "dimensionless", p.validMask, 3);
      warnings.push("Unit vector magnitudes check normalization only; principal directions are undefined at umbilic or unsupported vertices.");
    } else {
      addPrimitives(payload.summary ?? payload, measurements);
      addPrimitives(object(payload.summary).classCounts, measurements, "Class: ");
      if (result.kind === "diagnostics") {
        addPrimitives(payload.selfIntersection, measurements, "Self intersection: ");
        warnings.push("Self-intersection pairs are suspected intersections. Check the recorded coverage, truncation and backend before treating validation as complete.");
      }
      if (result.kind === "geodesic") warnings.push("Path length uses the recorded method and represented mesh; a graph path is constrained to mesh edges.");
    }
    for (const warning of [payload.warnings, payload.diagnostics])
      if (Array.isArray(warning)) warnings.push(...warning.filter((entry): entry is string => typeof entry === "string"));
    if (!measurements.length && !distributions.length) warnings.push("No supported quantitative summary is available for this result payload.");
  }
  if (!qualification.canUseCurrentValues) warnings.push("Numerical values are withheld. Open Analysis and recompute for the current mesh generation.");
  const claim = qualification.canUseCurrentValues
    ? `${meshReportLabel(result.kind)} was computed on the recorded mesh generation using ${result.backend}.`
    : `${meshReportLabel(result.kind)} has no current numerical claim.`;
  const independentCheck = "Source generation, result state and recorded dependencies are checked. No independent numerical certification or proven error bound is supplied.";
  const summary = { measurements, distributions, conventions, warnings: [...new Set(warnings)] };
  const publication = createResultPublication({ module: "mesh", resultId: `${resultKey}:v${result.resultVersion}`,
    source: { id: result.identity.meshId, revision: null, generation: null, hash: result.identity.revision },
    sourceStatus: qualification.status, status: qualification.canUseCurrentValues ? "recorded" : "withheld",
    reason: qualification.reason, recordedClaim: claim, independentCheck, summary });
  return { schema: "math3d.mesh-scientific-report/v1" as const, title: meshReportLabel(result.kind),
    source: result.identity, activeSource: mesh, qualification, claim, independentCheck,
    result: { key: resultKey, kind: result.kind, variant: result.variant, version: result.resultVersion,
      state: result.state, parameters: result.parameters, parameterHash: result.parameterHash,
      dependencies: result.dependencies, backend: result.backend, updatedAt: result.updatedAt,
      computeTimeMs: result.computeTimeMs, error: result.error }, ...summary, publication };
}
export type MeshScientificReport = ReturnType<typeof createMeshScientificReport>;

export function meshScientificReportCsv(report: MeshScientificReport): string {
  const rows: unknown[][] = [["report", "Schema", report.schema, ""], ["report", "Title", report.title, ""],
    ["assessment", "Status", report.qualification.status, ""], ["assessment", "Reason", report.qualification.reason, ""],
    ["assessment", "Claim", report.claim, ""], ["assessment", "Independent check", report.independentCheck, ""]];
  for (const [section, values] of [["source", report.source], ["activeSource", report.activeSource], ["result", report.result]] as const)
    for (const [label, value] of Object.entries(values)) rows.push([section, label,
      value && typeof value === "object" ? JSON.stringify(value) : value, ""]);
  for (const row of report.measurements) rows.push(["measurement", row.quantity, row.value, row.unit]);
  for (const row of report.distributions)
    for (const stat of ["min", "mean", "max", "std", "count", "excluded"] as const)
      rows.push(["distribution", `${row.quantity}: ${stat}`, row[stat], stat === "count" || stat === "excluded" ? "count" : row.unit]);
  for (const row of report.conventions) rows.push(["convention", row.quantity, row.value, row.unit]);
  for (const warning of report.warnings) rows.push(["warning", "Warning", warning, ""]);
  const cell = (value: unknown) => {
    const raw = value == null ? "" : String(value);
    const safe = /^\s*[=+\-@]/.test(raw) && typeof value !== "number" ? `'${raw}` : raw;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return ["section,quantity,value,unit", ...rows.map(row => row.map(cell).join(","))].join("\r\n") + "\r\n";
}

/** Offline, script-free HTML with print styles; all user and backend text is escaped. */
export function meshScientificReportHtml(report: MeshScientificReport): string {
  const escape = (value: unknown) => meshReportValue(value).replace(/[&<>"']/g,
    char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));
  const table = (headers: string[], rows: unknown[][]) => `<table><thead><tr>${headers.map(h => `<th scope="col">${escape(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(row => `<tr>${row.map((v, i) => i ? `<td>${escape(v)}</td>` : `<th scope="row">${escape(v)}</th>`).join("")}</tr>`).join("")}</tbody></table>`;
  const pairs = (value: Record<string, unknown>) => table(["Item", "Recorded value"], Object.entries(value));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Math3D · ${escape(report.title)}</title><style>
  :root{font:15px/1.6 system-ui,sans-serif;color:#17283e;background:#edf2f7}body{max-width:1080px;margin:36px auto;padding:40px;background:white;border-top:6px solid #176a95}h1{font-size:30px;margin:4px 0}h2{font-size:19px;margin-top:30px;color:#174e72}p{overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;font-size:13px;margin:14px 0}th,td{text-align:left;padding:9px;border-bottom:1px solid #dce5ed;overflow-wrap:anywhere}thead{background:#edf5fb}tbody th{font-weight:500}.status{border-left:4px solid #176a95;background:#f0f7fc;padding:14px}small{color:#53677b}@page{size:A4 landscape;margin:16mm}@media print{:root{background:white}body{margin:0;padding:0;max-width:none}thead{display:table-header-group}tr{break-inside:avoid}h2{break-after:avoid}}
  </style></head><body><small>MATH3D / MESH SCIENTIFIC REPORT</small><h1>${escape(report.title)}</h1><p>${escape(report.source.label)} · ${report.source.vertexCount} vertices · ${report.source.faceCount} faces</p><div class="status"><strong>${escape(report.qualification.status)}</strong><p>${escape(report.qualification.reason)}</p><p>${escape(report.claim)}</p></div>
  <h2>Source and reproducibility</h2>${pairs({ "Mesh ID": report.source.meshId, "Mesh revision / content fingerprint": report.source.revision,
    "Source": report.source.sourceLabel, "Result key": report.result.key, "Variant": report.result.variant,
    "Result version": report.result.version, "Backend": report.result.backend,
    "Recorded at (UTC)": new Date(report.result.updatedAt).toISOString(), "Compute time (ms)": report.result.computeTimeMs })}
  ${report.distributions.length ? `<h2>Field statistics</h2><p>Finite samples passing the recorded validity mask; standard deviation uses the population convention. Excluded samples are counted separately.</p>${table(["Quantity", "Unit", "Valid", "Excluded", "Minimum", "Mean", "Maximum", "Std. dev."], report.distributions.map(d => [d.quantity,d.unit,d.count,d.excluded,d.min,d.mean,d.max,d.std]))}` : ""}
  ${report.measurements.length ? `<h2>Measurements and checks</h2>${table(["Quantity", "Value", "Unit"],report.measurements.map(row => [row.quantity,row.value,row.unit]))}` : ""}
  <h2>Parameters</h2>${pairs(Object.fromEntries(Object.entries(report.result.parameters).map(([k,v]) => [k,JSON.stringify(v)])))}
  <h2>Dependencies</h2>${report.result.dependencies.length ? table(["Kind", "Variant", "Version", "Recorded state"],report.result.dependencies.map(d=>[d.kind,d.variant,d.resultVersion,d.state])) : "<p>No analysis dependencies recorded.</p>"}
  ${report.conventions.length ? `<h2>Methods and conventions</h2>${table(["Convention", "Definition"],report.conventions.map(row=>[row.quantity,row.value]))}` : ""}
  <h2>Limitations and warnings</h2><p>${escape(report.independentCheck)}</p>${report.result.error ? `<p>${escape(report.result.error)}</p>` : ""}<ul>${report.warnings.map(w=>`<li>${escape(w)}</li>`).join("")}</ul><small>Math3D · ${escape(report.schema)} · Use your browser’s Print command to print or save as PDF.</small></body></html>`;
}
