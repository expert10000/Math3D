import type { CurveDifferentialField, CurveSamplingStatistics } from "@math3d/core";
import type { CanonicalCurveDefinition, CurveIdentity } from "./contracts";
import type { CurveDiagnosticReport } from "./diagnostics";
import { buildCurveScalarPlots } from "./scalarPlots";
import { buildCurveReportVisualizations, curveReportVisualizationsHtml,
  type CurveReportProjection, type CurveReportVisualization } from "./curveReportVisualizations";

type Point = { x: number; y: number; z: number };
export type CurveReportEvidence = {
  identity: CurveIdentity;
  field: CurveDifferentialField | null;
  diagnostics: CurveDiagnosticReport;
  points: readonly Point[];
  arcLength: number;
  arcLengthMethod: string;
  sampledArcLength: number;
  arcLengthTableEntries: number;
  samplingStatistics: CurveSamplingStatistics | null;
  samplingErrors: readonly { t: number; error: number }[];
  probeParameter: number;
  errors: readonly string[];
};
export type CurveReportCell = string | number | null;
export type CurveReportTable = { caption: string; columns: string[]; rows: CurveReportCell[][] };
export type CurveReportSection = { id: string; title: string; paragraphs: string[]; tables: CurveReportTable[] };
const finite = (value: number | null | undefined): number | null =>
  value != null && Number.isFinite(value) ? value : null;
export const formatCurveReportValue = (value: CurveReportCell | undefined): string =>
  value == null ? "Unavailable" : typeof value === "number" ?
    Number.isFinite(value) ? Number(value.toPrecision(7)).toString() : "Unavailable" : value;
const vector = (point: Point | null | undefined): string | null => point &&
  [point.x, point.y, point.z].every(Number.isFinite)
  ? `(${[point.x, point.y, point.z].map(value => formatCurveReportValue(value)).join(", ")})` : null;
const yes = (value: boolean) => value ? "Yes" : "No";
const table = (caption: string, columns: string[], rows: CurveReportCell[][]): CurveReportTable => ({ caption, columns, rows });
const section = (id: string, title: string, paragraphs: string[], ...tables: CurveReportTable[]): CurveReportSection => ({ id, title, paragraphs, tables });
const sameSource = (a: CurveIdentity, b: CurveIdentity) => a.key === b.key &&
  a.curveId === b.curveId && a.curveRevision === b.curveRevision;

export function createCurveReport(definition: CanonicalCurveDefinition, evidence: CurveReportEvidence, now = Date.now(),
  options: { projection?: CurveReportProjection } = {}) {
  const report = {
    schema: "math3d.curve-analysis-report/v1" as const,
    title: `${definition.identity.label} · Curve analysis report`,
    source: { ...definition.identity, fingerprint: definition.fingerprint },
    generatedAt: new Date(now).toISOString(),
    status: "current" as "current" | "unavailable",
    sections: [] as CurveReportSection[],
    plots: [] as ReturnType<typeof buildCurveScalarPlots>,
    visualizations: [] as CurveReportVisualization[],
  };
  if (!sameSource(definition.identity, evidence.identity) || !sameSource(definition.identity, evidence.diagnostics.identity)) {
    report.status = "unavailable";
    report.sections.push(section("unavailable", "Analysis unavailable", [
      "Analysis evidence belongs to a different Curve revision. Recompute before exporting values.",
    ]));
    return report;
  }
  const { field, diagnostics } = evidence;
  const positionUnit = definition.units.position;
  const curvatureUnit = `1/${positionUnit}`;
  const sourceRows: CurveReportCell[][] = [
    ["Curve", definition.identity.label], ["Source ID", definition.identity.curveId],
    ["Revision", definition.identity.curveRevision], ["Representation", `${definition.representation} · ${definition.dimension}D`],
    ["Parameter domain", `${definition.domain.parameter} ∈ [${definition.domain.min}, ${definition.domain.max}]`],
    ["Closed / periodic", `${yes(definition.domain.closed)} / ${yes(definition.domain.periodic)}`],
    ["Position / parameter units", `${positionUnit} / ${definition.units.parameter}`],
    ["Orientation", definition.orientation.description], ["Coordinate system", definition.coordinateSystem],
  ];
  report.sections.push(section("definition", "Definition and source", [
    "This report describes the current Curve revision. Saved result references are listed separately in the sidebar.",
  ], table("Curve definition", ["Property", "Value"], sourceRows),
  table("Source expressions", ["Component", "Expression"], Object.entries(definition.source.expressions ?? {}).map(([key, value]) => [key, value])),
  table("Source configuration", ["Property", "Value"], Object.entries(definition.source.settings ?? {}).map(([key, value]) => [key, value == null ? null : String(value)])),
  table("Derivative capabilities", ["Quantity", "Availability"], Object.entries(definition.derivatives).map(([key, value]) => [key, value]))));
  const points = evidence.points.filter(point => [point.x, point.y, point.z].every(Number.isFinite));
  const geometryRows: CurveReportCell[][] = [
    ["Arc length", finite(evidence.arcLength), positionUnit, evidence.arcLengthMethod],
    ["Sampling arc-length table total", finite(evidence.sampledArcLength), positionUnit, "Recorded sampling / source table"],
    ["Absolute length difference", finite(evidence.arcLength) != null && finite(evidence.sampledArcLength) != null
      ? Math.abs(evidence.arcLength - evidence.sampledArcLength) : null, positionUnit, "Difference between the two recorded estimates; not an error bound"],
    ["Rendered samples", points.length, "count", "Finite rendered positions"],
  ];
  if (points.length) for (const axis of ["x", "y", "z"] as const) {
    const values = points.map(point => point[axis]);
    geometryRows.push([`Sampled ${axis} minimum`, Math.min(...values), positionUnit, "Sampled bounds"],
      [`Sampled ${axis} maximum`, Math.max(...values), positionUnit, "Sampled bounds"]);
  }
  const first = field?.points[0], last = field?.points.at(-1);
  if (first && last) geometryRows.push(["Parameter endpoint separation", finite(Math.hypot(
    first.position.x - last.position.x, first.position.y - last.position.y, first.position.z - last.position.z)),
  positionUnit, "Evaluated parameter endpoints"]);
  report.sections.push(section("geometry", "Length and spatial extent", [
    "Bounds describe the sampled positions. They do not certify global extrema between samples.",
  ], table("Geometric measurements", ["Quantity", "Value", "Unit", "Method / scope"], geometryRows)));
  if (field) {
    const rows: CurveReportCell[][] = ([
      ["Speed", "speed", `${positionUnit}/${definition.units.parameter}`],
      ["Curvature κ", "curvature", curvatureUnit], ["Signed curvature", "signedCurvature", curvatureUnit],
      ["Torsion τ", "torsion", curvatureUnit],
    ] as const).map(([label, key, unit]) => {
      const stats = field.statistics[key];
      return [label, finite(stats?.minimum), finite(stats?.average), finite(stats?.maximum),
        finite(stats?.minimumAt), finite(stats?.maximumAt), unit];
    });
    const radii = field.points.flatMap(point => finite(point.radiusOfCurvature) == null ? [] : [point.radiusOfCurvature!]);
    rows.push(["Radius of curvature", radii.length ? Math.min(...radii) : null,
      radii.length ? radii.reduce((sum, value) => sum + value, 0) / radii.length : null,
      radii.length ? Math.max(...radii) : null, null, null, positionUnit]);
    report.sections.push(section("differential", "Differential geometry", [
      `${field.points.length} differential samples · method ${field.provenance.method} · derivatives ${field.provenance.derivativeSource}.`,
      "Means are arithmetic means over valid differential samples. Undefined quantities remain unavailable; sampled values have no proven global error bound.",
    ], table("Sampled metric statistics", ["Quantity", "Minimum", "Mean", "Maximum", "t at minimum", "t at maximum", "Unit"], rows)));
    report.sections.push(section("frames", "Regularity, moving frames, and turning", [],
      table("Frame and turning evidence", ["Quantity", "Value", "Unit / scope"], [
        ["Regular samples", field.points.filter(point => point.regularity === "regular").length, "count"],
        ["Zero-speed samples", field.points.filter(point => point.regularity === "zero-speed").length, "count"],
        ["Invalid samples", field.points.filter(point => point.regularity === "invalid").length, "count"],
        ["Uncertain samples", field.points.filter(point => point.uncertain).length, "count"],
        ["Frenet frame defined", field.points.filter(point => point.frenetDefined).length, "count"],
        ["Bishop fallback used", field.points.filter(point => point.bishopFallbackUsed).length, "count"],
        ["Total signed turning angle", finite(field.totalTurningAngle), "rad · planar samples"],
        ["Turning number estimate", finite(field.turningNumber), "turns · planar samples"],
        ["Bishop holonomy", finite(field.bishopHolonomy), "rad"],
      ]), table("Inflection candidates", ["Parameter"], field.inflectionParameters.map(value => [finite(value)])),
      table("Planar convexity intervals", ["From t", "To t", "Classification"], field.convexityIntervals.map(entry => [entry.tMin, entry.tMax, entry.classification]))));
    const probe = field.points.reduce<typeof first>((best, point) =>
      !best || Math.abs(point.t - evidence.probeParameter) < Math.abs(best.t - evidence.probeParameter) ? point : best, undefined);
    if (probe) report.sections.push(section("probe", "Selected differential sample", [
      `Requested t = ${formatCurveReportValue(finite(evidence.probeParameter))}; nearest differential sample t = ${formatCurveReportValue(probe.t)}.`,
    ], table("Point, derivatives, and frame", ["Quantity", "Value"], [
      ["Position", vector(probe.position)], ["First derivative r′", vector(probe.firstDerivative)],
      ["Second derivative r″", vector(probe.secondDerivative)], ["Third derivative r‴", vector(probe.thirdDerivative)],
      ["Unit tangent T", vector(probe.tangent)], ["Frenet normal N", vector(probe.frenetNormal)],
      ["Frenet binormal B", vector(probe.frenetBinormal)], ["Bishop normal", vector(probe.bishopNormal)],
      ["Bishop binormal", vector(probe.bishopBinormal)], ["Speed", finite(probe.speed)],
      ["Curvature κ", finite(probe.curvature)], ["Torsion τ", finite(probe.torsion)],
      ["Radius of curvature", finite(probe.radiusOfCurvature)], ["Regularity", probe.regularity],
      ["Osculating-circle center", vector(probe.evidence.osculatingCircle?.center)],
      ["Osculating-plane normal", vector(probe.evidence.osculatingPlane?.normal)],
      ["Normal-plane normal", vector(probe.evidence.normalPlane?.normal)],
      ["Rectifying-plane normal", vector(probe.evidence.rectifyingPlane?.normal)],
      ["Evolute point", vector(probe.evidence.evolutePoint)],
      ["Ambient curvature", finite(probe.ambientCurvature)], ["Normal curvature", finite(probe.normalCurvature)],
      ["Geodesic curvature", finite(probe.geodesicCurvature)],
    ])));
    const errors = field.points.map(point => {
      const nearest = evidence.samplingErrors.reduce<(typeof evidence.samplingErrors)[number] | null>((best, row) =>
        !best || Math.abs(row.t - point.t) < Math.abs(best.t - point.t) ? row : best, null);
      return nearest?.error ?? Number.NaN;
    });
    report.plots = buildCurveScalarPlots(field, "parameter", errors);
  } else report.sections.push(section("differential", "Differential geometry", [
    "No differential field is available for this source. Polyline/source measurements are retained without assigning smooth-curve curvature or frames.",
  ]));
  const stats = evidence.samplingStatistics;
  report.sections.push(section("sampling", "Sampling and numerical quality", [
    "Sampling tolerance is a requested geometric criterion, not a proven error bound for curvature, torsion, or length.",
    "Maximum observed geometric error includes tested intervals before subdivision.",
  ], table("Sampling configuration and outcome", ["Property", "Value"], [
    ["Strategy", definition.sampling.strategy], ["Requested geometric tolerance", finite(definition.sampling.tolerance)],
    ["Requested minimum samples", finite(definition.sampling.minimumSamples)], ["Requested maximum samples", finite(definition.sampling.maximumSamples)],
    ["Maximum configured depth", finite(definition.sampling.maximumDepth)], ["Arc-length table entries", evidence.arcLengthTableEntries],
    ["Sampler mode", stats?.mode ?? null], ["Sampler sample count", stats?.sampleCount ?? null],
    ["Valid sampler samples", stats?.validSampleCount ?? null], ["Evaluations", stats?.evaluationCount ?? null],
    ["Evaluation budget", stats?.evaluationBudget ?? null], ["Subdivisions", stats?.subdivisionCount ?? null],
    ["Accepted intervals", stats?.acceptedIntervalCount ?? null], ["Maximum depth reached", stats?.maximumDepthReached ?? null],
    ["Maximum observed geometric error", finite(stats?.maxObservedGeometricError)],
    ["Maximum observed tangent angle (rad)", finite(stats?.maxObservedTangentAngle)],
    ["Duplicate seam sample removed", stats ? yes(stats.seamDuplicateRemoved) : null],
    ["Differential regularity tolerance", finite(field?.provenance.regularityTolerance)],
    ["Differential curvature tolerance", finite(field?.provenance.curvatureTolerance)],
  ])));
  const warnings = [...new Set([...definition.warnings, ...evidence.errors, ...(field?.warnings ?? [])])];
  report.sections.push(section("diagnostics", "Diagnostics, continuity, and intersections", [
    `${diagnostics.status.toUpperCase()} · ${diagnostics.warningCount} warning/error entries · ${diagnostics.entries.length} diagnostics.`,
    "Continuity and intersection checks describe the evaluated samples and tolerances; proximity candidates are not exact intersections.",
    ...warnings,
  ], table("Diagnostic findings", ["Severity", "Category", "Code", "Parameter interval", "Finding", "Method", "Distinction", "Suggested action"],
    diagnostics.entries.map(entry => [entry.severity, entry.category, entry.code, entry.parameterInterval.join(" … "), entry.message, entry.method, entry.distinction, entry.suggestedAction])),
  table("Continuity checks", ["t", "C0", "C1", "C2", "G1", "G2", "Position error", "First derivative error", "Second derivative error", "Tangent angle", "Curvature error"],
    diagnostics.continuity.map(entry => [entry.parameter, yes(entry.c0), yes(entry.c1), yes(entry.c2), yes(entry.g1), yes(entry.g2),
      finite(entry.positionError), finite(entry.firstDerivativeError), finite(entry.secondDerivativeError), finite(entry.tangentAngle), finite(entry.curvatureError)])),
  table("Intersection / proximity evidence", ["Kind", "Parameter A", "Parameter B", "Position", "Distance", "Tolerance", "Exact"],
    diagnostics.intersections.map(entry => [entry.kind, entry.parameterA, entry.parameterB, entry.point.map(value => formatCurveReportValue(value)).join(", "), entry.distance, entry.tolerance, yes(entry.exact)]))));
  if (definition.source.controlPoints?.length) report.sections.push(section("controls", "Spline and control structure", [],
    table("Control points", ["Index", "Coordinates", "Weight"], definition.source.controlPoints.map((point, index) =>
      [index, point.map(value => formatCurveReportValue(value)).join(", "), finite(definition.source.weights?.[index])])),
    table("Knots", ["Index", "Parameter"], (definition.source.knots ?? []).map((value, index) => [index, value]))));
  report.sections.push(section("dependencies", "Dependencies and provenance", [
    "Producer-recorded numerical analysis from Math3D Curve Core. No independent mathematical certification is performed by this report.",
  ], table("Source dependencies", ["Module", "Object", "Revision", "Relation"], definition.dependencies.map(entry => [entry.module, entry.objectId, entry.revision, entry.relation])),
  table("Report provenance", ["Property", "Value"], [["Source key", definition.identity.key],
    ["Source fingerprint", definition.fingerprint], ["Generated at (UTC)", report.generatedAt],
    ["Differential method", field?.provenance.method ?? null], ["Derivative source", field?.provenance.derivativeSource ?? null],
    ["Arc-length method", evidence.arcLengthMethod]])));
  report.sections.push(section("samples", "Differential sample data", [
    "Complete differential sample table for this report. Empty values represent undefined or unavailable quantities.",
  ], table("Differential samples", ["t", "x", "y", "z", "s", "Speed", "Curvature κ", "Signed curvature", "Torsion τ", "Radius", "Regularity"],
    (field?.points ?? []).map(point => [point.t, finite(point.position.x), finite(point.position.y), finite(point.position.z), finite(point.arcLength),
      finite(point.speed), finite(point.curvature), finite(point.signedCurvature), finite(point.torsion), finite(point.radiusOfCurvature), point.regularity])),
    table("Rendered positions", ["Index", "x", "y", "z"], points.map((point, index) => [index, point.x, point.y, point.z]))));
  report.visualizations = buildCurveReportVisualizations(definition, evidence, options.projection);
  return report;
}
export type CurveAnalysisReport = ReturnType<typeof createCurveReport>;
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));
const plotHtml = (report: CurveAnalysisReport): string => report.plots.map(row => {
  const valid = row.values.filter(entry => Number.isFinite(entry.x) && entry.value != null && Number.isFinite(entry.value));
  if (!valid.length) return "";
  const xMin = Math.min(...valid.map(entry => entry.x)), xMax = Math.max(...valid.map(entry => entry.x));
  const yMin = Math.min(...valid.map(entry => entry.value!)), yMax = Math.max(...valid.map(entry => entry.value!));
  const padding = Math.max(1e-9, Math.abs(yMin) * 0.02, (yMax - yMin) * 0.08);
  let connect = false;
  const path = row.values.map(entry => {
    if (!Number.isFinite(entry.x) || entry.value == null || !Number.isFinite(entry.value)) { connect = false; return ""; }
    const x = 35 + 530 * (entry.x - xMin) / Math.max(1e-12, xMax - xMin);
    const y = 110 - 95 * (entry.value - yMin + padding) / (yMax - yMin + 2 * padding);
    const command = `${connect ? "L" : "M"}${x.toFixed(3)},${y.toFixed(3)}`;
    connect = true;
    return command;
  }).join(" ");
  return `<figure><figcaption>${escapeHtml(row.label)} · ${escapeHtml(row.unit)} · range ${formatCurveReportValue(yMin)} … ${formatCurveReportValue(yMax)}</figcaption><svg role="img" aria-label="${escapeHtml(row.label)} against parameter" viewBox="0 0 600 135"><path d="M35,15 V110 H565" fill="none" stroke="#94a3b8"/><path d="${path}" fill="none" stroke="#2563eb" stroke-width="2"/><text x="35" y="130" font-size="11">t = ${formatCurveReportValue(xMin)}</text><text x="480" y="130" font-size="11">${formatCurveReportValue(xMax)}</text></svg></figure>`;
}).join("");
const markdownCell = (value: CurveReportCell) => formatCurveReportValue(value).replace(/\|/g, "\\|").replace(/[\r\n]+/g, " ");
export function curveReportMarkdown(report: CurveAnalysisReport): string {
  return [`# ${report.title}`, `Source: ${report.source.curveId} · revision ${report.source.curveRevision} · ${report.status}`,
    `Generated: ${report.generatedAt}`, ...report.sections.flatMap(entry => [
      `## ${entry.title}`, ...entry.paragraphs, ...entry.tables.flatMap(item => item.rows.length ? [
        `### ${item.caption}`, [`| ${item.columns.map(markdownCell).join(" | ")} |`,
        `| ${item.columns.map(() => "---").join(" | ")} |`,
        ...item.rows.map(row => `| ${row.map(markdownCell).join(" | ")} |`),
        ].join("\n"),
      ] : [`${item.caption}: no recorded entries.`]),
    ]), ...(report.visualizations.length ? ["## Visual appendix",
      "SVG figures are embedded as HTML. Use the HTML report or Print/PDF for consistent figure rendering.",
      ...report.visualizations.flatMap(figure => [`### ${figure.title}`, figure.caption, figure.svg]),
    ] : [])].join("\n\n");
}
export function curveReportHtml(report: CurveAnalysisReport): string {
  const esc = escapeHtml;
  const visualAppendix = curveReportVisualizationsHtml(report.visualizations);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(report.title)}</title><style>
    body{font:15px/1.5 system-ui,sans-serif;color:#17233a;max-width:1200px;margin:32px auto;padding:0 24px}h1{font-size:28px}h2{border-bottom:1px solid #ccd6e3;padding-bottom:8px;margin-top:32px}table{border-collapse:collapse;width:100%;margin:16px 0;font-size:12px}caption{text-align:left;font-weight:bold;margin-bottom:8px}th,td{border:1px solid #ccd6e3;padding:6px;text-align:left;overflow-wrap:anywhere}th{background:#edf3fa}svg{max-width:100%;height:130px}section{overflow-wrap:anywhere}@media print{body{margin:0;padding:0;font-size:10pt}thead{display:table-header-group}tr{break-inside:avoid}h2,h3,caption{break-after:avoid}}
    .curve-report-figures{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:18px}.curve-report-figures figure{margin:0;padding:12px;border:1px solid #ccd6e3;border-radius:8px;break-inside:avoid}.curve-report-figures svg{width:100%;height:auto}.curve-report-figures figcaption{font-size:12px;color:#475569}@media print{.curve-report-figures{grid-template-columns:1fr 1fr}.curve-report-figures figure{padding:6px}}
    </style></head><body><h1>${esc(report.title)}</h1><p>Source: ${esc(report.source.curveId)} · revision ${report.source.curveRevision} · ${report.status}</p><p>Generated: ${esc(report.generatedAt)}</p>
    ${report.sections.map(entry => `<section><h2>${esc(entry.title)}</h2>${entry.paragraphs.map(text => `<p>${esc(text)}</p>`).join("")}${entry.tables.map(item => item.rows.length ? `<table><caption>${esc(item.caption)}</caption><thead><tr>${item.columns.map(text => `<th>${esc(text)}</th>`).join("")}</tr></thead><tbody>${item.rows.map(row => `<tr>${row.map(value => `<td>${esc(formatCurveReportValue(value))}</td>`).join("")}</tr>`).join("")}</tbody></table>` : `<p>${esc(item.caption)}: no recorded entries.</p>`).join("")}${entry.id === "differential" ? plotHtml(report) : ""}</section>`).join("")}${visualAppendix}</body></html>`;
}
export function curveReportCsv(report: CurveAnalysisReport): string {
  const cell = (value: CurveReportCell) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const rows: CurveReportCell[][] = [["section", "row", "column", "value"],
    ["provenance", "source", "ID", report.source.curveId], ["provenance", "source", "revision", report.source.curveRevision],
    ["provenance", "report", "generatedAt", report.generatedAt], ["provenance", "report", "status", report.status]];
  for (const entry of report.sections) {
    entry.paragraphs.forEach((text, index) => rows.push([entry.title, index, "note", text]));
    for (const item of entry.tables) item.rows.forEach((row, index) => row.forEach((value, column) =>
      rows.push([`${entry.title} / ${item.caption}`, index, item.columns[column], value])));
  }
  return rows.map(row => row.map(cell).join(",")).join("\n");
}
