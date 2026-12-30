import { normalizeAnalysisResultEnvelope } from "./analysisResults";
import { structuralHash, isDocumentIdentity } from "./documentIdentity";
import type { Graph2DDocument } from "./graph2dDocument";
import { analyzeGraph2DCriticalPoints } from "./graph2dCriticalPoints";
import { analyzeGraph2DIntegral } from "./graph2dIntegral";
import { analyzeGraph2DAreaBetweenFunctions } from "./graph2dAreaBetweenFunctions";
import { analyzeGraph2DArcLength } from "./graph2dArcLength";
import { analyzeGraph2DIntersections } from "./graph2dIntersections";
import { analyzeGraph2DPolarMeasurement } from "./graph2dPolarMeasurements";
import { evaluateGraph2DExpression } from "./graph2dExpression";
import { previewGraph2DParameterValues } from "./graph2dParameters";
import { sampleGraph2DExplicit, type Graph2DSampleSegment } from "./graph2dSampling";
import { escapeGraph2DPublicationText, type Graph2DPublicationTable } from "./graph2dPublication";
import { graph2DPublicationCSVCell, graph2DPublicationAnalysisTable } from "./graph2dPublication";
import { computeGraphReportExtension } from "./graph2dReportAnalysis";
import type { Graph2DPointRow } from "./graph2dPointSeries";
import type { Graph2DRegressionModel } from "./graph2dRegression";
import { parseGraph2DDocument } from "./graph2dDocument";
import { computeGraphReportStudy } from "./graph2dReportStudies";
import { GRAPH2D_PARAMETRIC_SIGNED_AREA_VERSION } from "./graph2dParametricSignedArea";
import { GRAPH2D_PARAMETRIC_ARC_LENGTH_ALGORITHM_VERSION } from "./graph2dParametricArcLength";

import { GRAPH2D_PARAMETRIC_SINGULARITIES_VERSION } from "./graph2dParametricSingularities";

import { GRAPH2D_SINGULARITY_LOOP_VERSION, validateGraphReportSingularityLoopLink, type GraphReportSingularityLoopLink } from "./graph2dSingularityLoop";

export const GRAPH_REPORT_OPERATIONS = ["critical", "integral", "arc-length", "intersections", "comparison", "area-between", "sweep", "derivatives", "intervals", "differential", "parametric-length", "parametric-area", "parametric-self-crossings", "parametric-singularities", "parametric-singularity-loop", "regression", "ode", "sweep-metrics", "convergence", "study-map", "workspace"] as const;
export type GraphReportOperation = typeof GRAPH_REPORT_OPERATIONS[number];
export type GraphReportSettings = { min: number; max: number; tolerance: number; maxEvaluations: number;
  secondObjectId: string; parameter: string; parameterMin: number; parameterMax: number; samples: number; fixedX: number;
  thirdObjectId?: string;
  regressionModel?: Graph2DRegressionModel; smoothing?: number; fitAmplitude?: number; fitRate?: number; fitMidpoint?: number;
  eventLevel?: number; eventDirection?: "both" | "rising" | "falling"; sweepMetric?: "integral" | "arc-length" | "zero-count";
  refinementLevels?: number; parameter2?: string; parameter2Min?: number; parameter2Max?: number; mapSize?: number; closureTolerance?: number; singularityLoop?: GraphReportSingularityLoopLink };
export type GraphReportTarget = { label: string; objectId: string; point?: { x: number; y: number };
  interval?: { min: number; max: number }; secondaryObjectId?: string };
export type GraphReportResult = { id: string; source: Graph2DDocument["identity"]; objectId: string; label: string;
  operation: GraphReportOperation; status: "complete" | "incomplete" | "unsupported"; method: string;
  settings: GraphReportSettings; warnings: string[]; columns: string[]; rows: (string | number | null)[][];
  targets: GraphReportTarget[]; segments: Graph2DSampleSegment[]; publication: Graph2DPublicationTable | null };
export type GraphReportLayout = { title: string; annotation: string; resultIds: string[]; orientation: "portrait" | "landscape" };
export type ProjectGraphReport = { format: "math3d.graph-report.v1"; id: string; name: string; createdAt: number;
  source: Graph2DDocument["identity"]; settings: GraphReportSettings; plan: { scope: "selected" | "scene"; objectIds: string[]; operations: GraphReportOperation[]; compatibleOnly?: boolean }; results: GraphReportResult[];
  figure: string | null; units: { x: string; y: string }; layout: GraphReportLayout;
  recipe?: { id: string; revision: number; parentId: string | null; sourceDocument: Graph2DDocument; changes: string[] } };
export const graphReportResultCurrent = (document: Graph2DDocument, result: Pick<GraphReportResult, "source">) =>
  document.identity.id === result.source.id && document.identity.revision === result.source.revision &&
  document.identity.structuralHash === result.source.structuralHash;
/** Algorithm validity is separate from source currency. Never rewrite a saved numerical record. */
export function graphReportAlgorithmWarning(result: Pick<GraphReportResult, "operation" | "publication" | "status">): string | null {
  if (result.operation === "parametric-singularity-loop") {
    const p=result.publication?.publication.provenance.operation;
    if (result.status==="unsupported" && !p) return null;
    const versions=p?.parameters.versions as { scan?: unknown; area?: unknown; length?: unknown } | undefined;
    if(p?.type==="graph2d.parametric-singularity-loop" && p.algorithmVersion===GRAPH2D_SINGULARITY_LOOP_VERSION &&
      versions?.scan===GRAPH2D_PARAMETRIC_SINGULARITIES_VERSION && versions?.area===GRAPH2D_PARAMETRIC_SIGNED_AREA_VERSION && versions?.length===GRAPH2D_PARAMETRIC_ARC_LENGTH_ALGORITHM_VERSION) return null;
    return "Linked loop algorithm requires rerun from a current singularity scan; recorded observations are retained.";
  }
  if (result.operation === "parametric-singularities") {
    if (result.status === "unsupported" && !result.publication) return null;
    const evidence = result.publication?.publication.provenance.operation;
    if (evidence?.type === "graph2d.parametric-singularities" && evidence.algorithmVersion === GRAPH2D_PARAMETRIC_SINGULARITIES_VERSION) return null;
    return `Singularity algorithm v${evidence?.algorithmVersion ?? "unverified"} requires rerun with v${GRAPH2D_PARAMETRIC_SINGULARITIES_VERSION}. Recorded observations are retained, not revalidated.`;
  }
  if (!["parametric-area", "parametric-length"].includes(result.operation) || result.status === "unsupported" && !result.publication) return null;
  const operation = result.publication?.publication.provenance.operation;
  const length = result.operation === "parametric-length", version = length ? GRAPH2D_PARAMETRIC_ARC_LENGTH_ALGORITHM_VERSION : GRAPH2D_PARAMETRIC_SIGNED_AREA_VERSION;
  if (operation?.type === (length ? "graph2d.parametric-arc-length" : "graph2d.parametric-signed-area") && operation.algorithmVersion === version) return null;
  return `${length ? "Traversal-length" : "Signed-area"} algorithm v${operation?.algorithmVersion ?? "unverified"} requires rerun with v${version}: earlier uniform sampling could miss ${length ? "speed variation" : "repeated loops"}. Recorded values and provenance are retained as historical algorithm evidence, not revalidated results.`;
}
export function validateGraphReportSettings(s: GraphReportSettings): void {
  if (s?.singularityLoop !== undefined) validateGraphReportSingularityLoopLink(s.singularityLoop);
  if (s?.thirdObjectId !== undefined && (typeof s.thirdObjectId !== "string" || s.thirdObjectId.length > 160))
    throw new TypeError("Choose a valid third function identifier.");
  if (s?.closureTolerance !== undefined && (!Number.isFinite(s.closureTolerance) || s.closureTolerance <= 0)) throw new TypeError("Choose a positive finite absolute closure tolerance.");
  if (s && (s.refinementLevels !== undefined && (!Number.isInteger(s.refinementLevels) || s.refinementLevels < 3 || s.refinementLevels > 6) ||
    s.mapSize !== undefined && (!Number.isInteger(s.mapSize) || s.mapSize < 2 || s.mapSize > 12) ||
    s.parameter2 !== undefined && (typeof s.parameter2 !== "string" || s.parameter2.length > 32) ||
    [s.parameter2Min, s.parameter2Max].some(v => v !== undefined && (!Number.isFinite(v) || Math.abs(v) > 1e6)) ||
    s.parameter2Min !== undefined && s.parameter2Max !== undefined && s.parameter2Min >= s.parameter2Max)) throw new TypeError("Choose 3–6 refinement levels, a 2–12 map size and increasing finite second-parameter bounds.");
  if (!s || ![s.min, s.max, s.tolerance, s.parameterMin, s.parameterMax, s.fixedX].every(Number.isFinite) ||
    s.min >= s.max || s.tolerance <= 0 || s.tolerance > .1 || !Number.isInteger(s.maxEvaluations) ||
    s.maxEvaluations < 32 || s.maxEvaluations > 12000 || !Number.isInteger(s.samples) || s.samples < 2 || s.samples > 64 ||
    s.parameterMin >= s.parameterMax || Math.max(Math.abs(s.parameterMin), Math.abs(s.parameterMax)) > 1e6 ||
    typeof s.parameter !== "string" || s.parameter.length > 32 || typeof s.secondObjectId !== "string" || s.secondObjectId.length > 160)
    throw new TypeError("Choose increasing finite bounds, tolerance 0–0.1, 32–12000 evaluations and 2–64 sweep samples.");
  if (s.regressionModel !== undefined && !["linear", "quadratic", "cubic", "quartic", "spline", "exponential-decay", "logistic-growth"].includes(s.regressionModel) ||
      [s.smoothing, s.fitAmplitude, s.fitRate, s.fitMidpoint, s.eventLevel].some(n => n !== undefined && !Number.isFinite(n)) ||
      s.smoothing !== undefined && (s.smoothing < 0 || s.smoothing > 1e6) ||
      s.eventDirection !== undefined && !["both", "rising", "falling"].includes(s.eventDirection) ||
      s.sweepMetric !== undefined && !["integral", "arc-length", "zero-count"].includes(s.sweepMetric)) throw new TypeError("Invalid report fitting, event or sweep settings.");
}
/** One bounded, synchronous kernel invocation; the host runs it in a killable worker. */
export function computeGraphReport(document: Graph2DDocument, objectId: string, operation: GraphReportOperation,
  settings: GraphReportSettings, rows: readonly Graph2DPointRow[] | null = null): GraphReportResult {
  validateGraphReportSettings(settings);
  if (Object.hasOwn(settings, "thirdObjectId") && settings.thirdObjectId === undefined) {
    const { thirdObjectId: _unset, ...pairSettings } = settings;
    settings = pairSettings;
  }
  if (!GRAPH_REPORT_OPERATIONS.includes(operation)) throw new TypeError("Unknown report operation.");
  const object = document.source.objects.find(o => o.id === objectId);
  if (!object) throw new TypeError("Report source object is missing.");
  const result: GraphReportResult = { id: `graph-report-${structuralHash({ source: document.identity, objectId, operation, settings }).slice(7)}`,
    source: { ...document.identity }, objectId, label: `${object.label} · ${operation}`, operation, status: "unsupported",
    method: "unavailable", settings: { ...settings }, warnings: [], columns: [], rows: [], targets: [], segments: [], publication: null };
  if (operation === "convergence" || operation === "study-map") { computeGraphReportStudy(document, result, computeGraphReport); return result; }
  if (["derivatives", "intervals", "differential", "parametric-length", "parametric-area", "parametric-self-crossings", "parametric-singularities", "parametric-singularity-loop", "regression", "ode", "sweep-metrics", "workspace"].includes(operation)) {
    computeGraphReportExtension(document, object, result, rows);
    if (new TextEncoder().encode(JSON.stringify(result)).length > 384 * 1024) throw new RangeError("Report result exceeds its 384 KiB budget.");
    return result;
  }
  const explicit = object.kind === "explicit-cartesian";
  if (!explicit && !(object.kind === "polar" && (operation === "integral" || operation === "arc-length"))) {
    result.warnings.push(`${operation} requires an explicit y(x) function${operation === "integral" || operation === "arc-length" ? " or polar source" : ""}; ${object.kind} is unsupported for this operation.`);
    return result;
  }
  const interval = { min: Math.max(settings.min, object.domain.min), max: Math.min(settings.max, object.domain.max) };
  if (interval.min >= interval.max) { result.warnings.push("Requested interval does not overlap the authored domain."); return result; }
  const describeSource = (source: typeof object) => {
    const expression = source.kind === "polar" ? source.rExpression.source : source.expression.source;
    return `${source.label}: ${source.kind === "polar" ? "r(θ)" : "y(x)"} = ${expression.slice(0, 1200)}${expression.length > 1200 ? "… (truncated; original source hash retained)" : ""}; authored domain ${source.domain.includeMin ? "[" : "("}${source.domain.min}, ${source.domain.max}${source.domain.includeMax ? "]" : ")"}.`;
  };
  result.warnings.push(`Source ${describeSource(object)}`, `Effective interval [${interval.min}, ${interval.max}]. Declared x unit: ${document.display.axes.axisLabels?.xUnit || "unspecified"}; y unit: ${document.display.axes.axisLabels?.yUnit || "unspecified"}. No dimensional conversion is inferred.`);
  result.warnings.push("Floating-point numerical observation; estimates are not certified error bounds. Authored domains and gaps are retained.");
  const common = { document, objectId, interval, tolerance: settings.tolerance, maxEvaluations: settings.maxEvaluations };
  if (operation === "critical") {
    const analysis = analyzeGraph2DCriticalPoints(common);
    result.status = analysis.status === "unavailable" ? "unsupported" : analysis.status;
    result.method = analysis.publication.provenance.operation.algorithm;
    result.columns = ["Kind", "x", "y", "Residual", "Quality"];
    result.rows = analysis.candidates.map(p => [p.kind, p.x, p.y, p.residual, p.quality]);
    result.targets = analysis.candidates.map(p => ({ label: `${p.kind} at ${p.x.toPrecision(6)}`, objectId, point: { x: p.x, y: p.y } }));
    result.warnings.push(...analysis.diagnostics.map(d => d.message));
    result.publication = graph2DPublicationAnalysisTable(analysis);
  } else if (operation === "integral" || operation === "arc-length") {
    const analysis = object.kind === "polar" ? analyzeGraph2DPolarMeasurement({ ...common, kind: operation === "integral" ? "swept-area" : "arc-length" }) :
      operation === "integral" ? analyzeGraph2DIntegral({ ...common, mode: "signed" }) : analyzeGraph2DArcLength(common);
    result.status = analysis.status === "unavailable" ? "unsupported" : analysis.status; result.method = analysis.publication.provenance.operation.algorithm;
    result.columns = ["Value", "Estimated error", "Status", "Evaluations"];
    result.rows = [[analysis.value, analysis.errorEstimate, analysis.status, analysis.evaluations]];
    result.targets = [{ label: `${operation} interval [${interval.min}, ${interval.max}]`, objectId, interval }];
    result.publication = graph2DPublicationAnalysisTable(analysis);
    if (object.kind === "polar") result.warnings.push("Bounds are angles θ. Swept area retains traversal multiplicity.");
    result.warnings.push(...analysis.publication.diagnostics.map(d => d.message));
    if ("fillSegments" in analysis) result.segments = analysis.fillSegments.map(s => ({ points: s.points, openStart: false, openEnd: false }));
  } else if (operation === "intersections" || operation === "comparison" || operation === "area-between") {
    const second = document.source.objects.find(o => o.id === settings.secondObjectId);
    if (!explicit || second?.kind !== "explicit-cartesian" || second.id === objectId) {
      result.warnings.push("Choose two distinct explicit functions for a pair comparison."); return result;
    }
    const third = operation === "area-between" && settings.thirdObjectId ? document.source.objects.find(o => o.id === settings.thirdObjectId) : undefined;
    if (operation === "area-between" && settings.thirdObjectId && (third?.kind !== "explicit-cartesian" || third.id === objectId || third.id === second.id)) {
      result.warnings.push("Choose a distinct third explicit function for an envelope."); return result;
    }
    const overlap = { min: Math.max(interval.min, second.domain.min, third?.kind === "explicit-cartesian" ? third.domain.min : -Infinity),
      max: Math.min(interval.max, second.domain.max, third?.kind === "explicit-cartesian" ? third.domain.max : Infinity) };
    if (overlap.min >= overlap.max) { result.warnings.push("The authored domains do not share this interval."); return result; }
    result.warnings.push(`Second source ${describeSource(second)}`, `Effective pair overlap [${overlap.min}, ${overlap.max}].`);
    if (operation === "area-between") {
      const requested = { min: settings.min, max: settings.max };
      const analysis = analyzeGraph2DAreaBetweenFunctions({ ...common, secondObjectId: second.id, thirdObjectId: third?.id, requested, interval: overlap });
      const shortLabel = (label: string) => label.length > 140 ? `${label.slice(0, 139)}…` : label;
      const pair=analysis.comparison;
      if ("envelopeChanges" in pair && third?.kind === "explicit-cartesian") {
        result.warnings.push(`Third source ${describeSource(third)}`,
          `Sampled envelope changes (up to 64) · ${pair.envelopeChanges?.map(change => `[${change.min}, ${change.max}]`).join(", ") || "none resolved"}`);
        result.label = `Envelope area · ${[object, second, third].map(source => shortLabel(source.label)).join(", ")}`;
      } else {
        result.warnings.push("Signed first minus second = "+(pair.signed??"unresolved")+" · estimated error "+(pair.signedError??"unavailable"),
          ...("branches" in pair && pair.branches ? [
            `Sampled branch observations · ${pair.branches.observations.length}${pair.branches.truncated ? " (truncated)" : ""}.`,
          ] : []));
        result.label = `Area between functions · ${shortLabel(object.label)} and ${shortLabel(second.label)}`;
      }
      result.status = analysis.status;
      result.method = analysis.publication.provenance.operation.algorithm;
      result.columns = ["Area", "Estimated error", "Effective x min", "Effective x max", "Function evaluations"];
      result.rows = [[analysis.value, analysis.errorEstimate, overlap.min, overlap.max, analysis.evaluations]];
      result.targets = [{ label: "Common authored x interval", objectId, interval: overlap }];
      result.warnings.push(...analysis.publication.warnings, ...analysis.diagnostics.map(d => d.message));
      result.publication = graph2DPublicationAnalysisTable(analysis);
      return result;
    }
    if (operation === "comparison" && settings.maxEvaluations < 64) { result.warnings.push("Difference comparisons need at least 64 evaluations shared by the intersection and sampling kernels."); return result; }
    const differenceBudget = operation === "comparison" ? Math.max(32, Math.min(2048, Math.floor(settings.maxEvaluations / 4))) : 0;
    const intersectionBudget = settings.maxEvaluations - differenceBudget;
    const analysis = analyzeGraph2DIntersections({ document, firstObjectId: objectId, secondObjectId: second.id,
      interval: overlap, maxEvaluations: intersectionBudget });
    result.status = analysis.status === "unavailable" ? "unsupported" : analysis.status;
    result.method = analysis.publication.provenance.operation.algorithm;
    result.columns = ["x", "y", "Residual", "Classification", "Quality"];
    result.rows = analysis.candidates.map(p => [p.x, p.y, p.residual, p.classification, p.quality]);
    result.targets = analysis.candidates.map(p => ({ label: `Intersection at ${p.x.toPrecision(6)}`, objectId,
      secondaryObjectId: second.id, point: { x: p.x, y: p.y } }));
    result.warnings.push(...analysis.publication.diagnostics.map(d => d.message));
    result.warnings.push("Intersection residual tolerance follows the existing intersection kernel; the Report tolerance control does not override it.");
    result.publication = graph2DPublicationAnalysisTable(analysis);
    if (operation === "comparison") {
      const ast = { version: object.expression.ast.version, root: { kind: "binary" as const, operator: "-" as const,
        left: object.expression.ast.root, right: second.expression.ast.root, span: { start: 0, end: 0 } } };
      const sampled = sampleGraph2DExplicit({ ast, variables: Object.fromEntries(document.source.variables.map(v => [v.name, v.value])),
        domain: { ...overlap, includeMin: (overlap.min !== object.domain.min || object.domain.includeMin) && (overlap.min !== second.domain.min || second.domain.includeMin),
          includeMax: (overlap.max !== object.domain.max || object.domain.includeMax) && (overlap.max !== second.domain.max || second.domain.includeMax) },
        viewport: { ...document.display.viewport, ...{ xMin: overlap.min, xMax: overlap.max }, xScale: undefined, yScale: undefined },
        width: 800, height: 500, policy: { maxSamples: differenceBudget, maxDepth: 12, tolerancePx: 1 } });
      result.segments = sampled.segments.slice();
      if (!sampled.converged) result.status = "incomplete";
      result.method += " + bounded adaptive f−g samples";
      result.warnings.push(`Evaluation budget split: ${intersectionBudget} intersections + ${differenceBudget} difference samples.`);
      result.warnings.push(`Difference curve is ${object.label} − ${second.label}. Intersection list is bounded and may miss unresolved/narrow features.`);
    }
  } else if (operation === "sweep" && explicit) {
    const parameter = document.source.variables.find(p => p.name === settings.parameter);
    if (!parameter?.control || settings.parameterMin < parameter.control.min || settings.parameterMax > parameter.control.max ||
      settings.fixedX < object.domain.min || settings.fixedX > object.domain.max ||
      settings.fixedX === object.domain.min && !object.domain.includeMin || settings.fixedX === object.domain.max && !object.domain.includeMax) {
      result.warnings.push("Select a saved parameter, a sweep inside its control range, and x inside the authored domain."); return result;
    }
    result.status = "complete"; result.method = "bounded-point-value-sweep-v1";
    result.columns = [parameter.name, `y at x=${settings.fixedX}`, "Status"];
    if (settings.samples > settings.maxEvaluations) { result.status = "unsupported"; result.warnings.push("Sweep samples exceed the total evaluation budget."); return result; }
    const variables = Object.fromEntries(document.source.variables.map(v => [v.name, v.value]));
    let points: { x: number; y: number }[] = [];
    for (let i = 0; i < settings.samples; i++) {
      const x = settings.parameterMin + (settings.parameterMax - settings.parameterMin) * i / (settings.samples - 1);
      const frame = previewGraph2DParameterValues(document, { [parameter.name]: x });
      const frameVariables = Object.fromEntries(frame.source.variables.map(v => [v.name, v.value]));
      const value = evaluateGraph2DExpression(object.expression.ast, { ...variables, ...frameVariables, x: settings.fixedX }, { maxEvaluations: Math.max(1, Math.floor(settings.maxEvaluations / settings.samples)) });
      result.rows.push([x, value.ok ? value.value : null, value.ok ? "sampled" : "undefined"]);
      if (value.ok) points.push({ x, y: value.value });
      else { result.status = "incomplete"; if (points.length) result.segments.push({ points, openStart: false, openEnd: true }); points = []; }
    }
    if (points.length) result.segments.push({ points, openStart: false, openEnd: false });
    result.warnings.push(`Horizontal sweep coordinate is ${parameter.name}${parameter.control.unit ? ` (${parameter.control.unit})` : " (unit unspecified)"}; fixed authored x=${settings.fixedX}. Finite samples cannot certify behavior between samples.`);
  }
  if (result.publication) result.warnings.push(...result.publication.publication.warnings);
  result.warnings = [...new Set(result.warnings)];
  if (result.status === "unsupported") { result.targets = []; result.segments = []; }
  if (new TextEncoder().encode(JSON.stringify(result)).length > 384 * 1024) throw new RangeError("Report result exceeds its 384 KiB budget.");
  return result;
}

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown, n: number): v is string => typeof v === "string" && v.length <= n;
const point = (v: unknown) => record(v) && typeof v.x === "number" && Number.isFinite(v.x) && typeof v.y === "number" && Number.isFinite(v.y);
/** Strict bounded Project evidence envelope. Never executes imported source or SVG markup. */
export function parseProjectGraphReport(value: unknown): ProjectGraphReport {
  if (new TextEncoder().encode(JSON.stringify(value)).length > 384 * 1024 || !record(value) ||
    Object.keys(value).filter(k => k !== "recipe").sort().join() !== ["format", "id", "name", "createdAt", "source", "settings", "plan", "results", "figure", "units", "layout"].sort().join() ||
    value.format !== "math3d.graph-report.v1" || !text(value.id, 100) || !/^[a-zA-Z0-9_-]+$/.test(value.id) ||
    !text(value.name, 160) || !value.name.trim() || !Number.isSafeInteger(value.createdAt) || Number(value.createdAt) < 0 ||
    !isDocumentIdentity(value.source) || !String(value.source.id).startsWith("math3d:graph2d:") ||
    !Array.isArray(value.results) || value.results.length > 48 ||
    value.figure !== null && (!text(value.figure, 128 * 1024) || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(value.figure)) ||
    !record(value.units) || !text(value.units.x, 64) || !text(value.units.y, 64) || !record(value.layout) ||
    !text(value.layout.title, 160) || !text(value.layout.annotation, 2000) || !["portrait", "landscape"].includes(String(value.layout.orientation)) ||
    !Array.isArray(value.layout.resultIds) || value.layout.resultIds.length > 48 || !value.layout.resultIds.every(id => text(id, 160)))
    throw new TypeError("Invalid or oversized Project Graph report.");
  validateGraphReportSettings(value.settings as GraphReportSettings);
  if (value.recipe !== undefined) {
    const r = value.recipe;
    if (!record(r) || Object.keys(r).sort().join() !== ["id", "revision", "parentId", "sourceDocument", "changes"].sort().join() ||
      !text(r.id, 100) || !r.id || !Number.isSafeInteger(r.revision) || Number(r.revision) < 1 || Number(r.revision) > 1000000 ||
      r.parentId !== null && !text(r.parentId, 100) || !Array.isArray(r.changes) || r.changes.length > 96 || !r.changes.every(c => text(c, 2048))) throw new TypeError("Invalid Graph recipe revision.");
    const source = parseGraph2DDocument(JSON.stringify(r.sourceDocument));
    if (!graphReportResultCurrent(source, { source: value.source })) throw new TypeError("Recipe source snapshot differs from report identity.");
  }
  if (!record(value.plan) || !["selected", "scene"].includes(String(value.plan.scope)) || !Array.isArray(value.plan.objectIds) || value.plan.objectIds.length > 64 ||
    !value.plan.objectIds.every(id => text(id, 160)) || !Array.isArray(value.plan.operations) || value.plan.operations.length > GRAPH_REPORT_OPERATIONS.length ||
    !value.plan.operations.every(op => GRAPH_REPORT_OPERATIONS.includes(op as GraphReportOperation))) throw new TypeError("Invalid Graph report compute plan.");
  if (value.plan.compatibleOnly !== undefined && typeof value.plan.compatibleOnly !== "boolean") throw new TypeError("Invalid report compatibility mode.");
  for (const result of value.results) {
    if (!record(result) || Object.keys(result).sort().join() !== ["id", "source", "objectId", "label", "operation", "status", "method", "settings", "warnings", "columns", "rows", "targets", "segments", "publication"].sort().join() || !text(result.id, 160) || !text(result.objectId, 160) || !text(result.label, 320) || !text(result.method, 320) ||
      !GRAPH_REPORT_OPERATIONS.includes(result.operation as GraphReportOperation) || !["complete", "incomplete", "unsupported"].includes(String(result.status)) ||
      JSON.stringify(result.source) !== JSON.stringify(value.source) || !Array.isArray(result.columns) || result.columns.length > 16 ||
      !result.columns.every(c => text(c, 160)) || !Array.isArray(result.rows) || result.rows.length > 4096 ||
      !result.rows.every(row => Array.isArray(row) && row.length === (result.columns as unknown[]).length && row.every(c => c === null || text(c, 2048) || typeof c === "number" && Number.isFinite(c))) ||
      !Array.isArray(result.warnings) || result.warnings.length > 128 || !result.warnings.every(w => text(w, 2048)) ||
      !Array.isArray(result.targets) || result.targets.length > 256 || !result.targets.every(t => record(t) && text(t.objectId, 160) && text(t.label, 320) &&
        (t.point === undefined || point(t.point)) && (t.interval === undefined || record(t.interval) && Number.isFinite(t.interval.min) && Number.isFinite(t.interval.max) && Number(t.interval.min) < Number(t.interval.max))) ||
      !Array.isArray(result.segments) || result.segments.length > 4096 || !result.segments.every(s => record(s) && Array.isArray(s.points) && s.points.length <= 4096 && s.points.every(point)))
      throw new TypeError("Invalid Graph report numerical evidence.");
    validateGraphReportSettings(result.settings as GraphReportSettings);
    if (result.publication !== null) {
      const table = result.publication;
      if (!record(table) || !Array.isArray(table.columns) || table.columns.length > 16 || !table.columns.every(c => text(c, 160)) ||
          !Array.isArray(table.rows) || table.rows.length > 4096 || !table.rows.every(row => Array.isArray(row) && row.length === (table.columns as unknown[]).length &&
            row.every(c => c === null || text(c, 2048) || typeof c === "number" && Number.isFinite(c)))) throw new TypeError("Invalid saved analysis table.");
      const checked = normalizeAnalysisResultEnvelope(table.publication);
      if (!checked.ok) throw new TypeError("Invalid saved analysis provenance.");
      const source = checked.value.provenance.source;
      if (source.documentId !== (result.source as Graph2DDocument["identity"]).id || source.revision !== (result.source as Graph2DDocument["identity"]).revision ||
          source.structuralHash !== (result.source as Graph2DDocument["identity"]).structuralHash) throw new TypeError("Saved analysis provenance differs from its report source.");
    }
  }
  const results = value.results as GraphReportResult[];
  if (new Set(results.map(r => r.id)).size !== results.length || value.layout.resultIds.some(id => !results.some(r => r.id === id)))
    throw new TypeError("Graph report result references are inconsistent.");
  return JSON.parse(JSON.stringify(value)) as ProjectGraphReport;
}
const reportStudySvg = (result: GraphReportResult): string => {
  if (result.operation === "study-map") {
    const rows = result.rows, n = result.settings.mapSize ?? 5, values = rows.filter(r => r[4] === "complete" && typeof r[2] === "number").map(r => r[2] as number);
    if (!rows.length) return "";
    const min = Math.min(...values), max = Math.max(...values), escape = escapeGraph2DPublicationText;
    return `<figure><svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Two-parameter measurement map" viewBox="0 0 640 330" style="width:100%;max-height:190px">${rows.map((r, i) => {
      const valid = r[4] === "complete" && typeof r[2] === "number", ratio = valid ? ((r[2] as number) - min) / (max - min || 1) : 0;
      return `<rect x="${55 + i % n * 530 / n}" y="${15 + (n - 1 - Math.floor(i / n)) * 260 / n}" width="${530 / n - 2}" height="${260 / n - 2}" fill="${valid ? `hsl(${220 - ratio * 170},65%,30%)` : "#e2e8f0"}"/><text x="${60 + i % n * 530 / n}" y="${32 + (n - 1 - Math.floor(i / n)) * 260 / n}" font-size="20" fill="${valid ? "white" : "#334155"}">${valid ? n <= 6 ? Number((r[2] as number).toPrecision(3)) : "" : "×"}</text>`;
    }).join("")}<text x="55" y="300" font-size="20">${escape(result.settings.parameter)}: ${result.settings.parameterMin} to ${result.settings.parameterMax}</text><text x="55" y="324" font-size="18">${escape(result.settings.parameter2 ?? "")}: ${result.settings.parameter2Min ?? -1} to ${result.settings.parameter2Max ?? 1}; × unresolved / undefined</text></svg><figcaption>Discrete ${escape(result.settings.sweepMetric ?? "integral")} samples. Complete-cell scale ${values.length ? `${min.toPrecision(5)} to ${max.toPrecision(5)}` : "unavailable"}. Cell evidence follows below; masked cells are never interpolated.</figcaption></figure>`;
  }
  if (! ["comparison", "sweep", "sweep-metrics", "regression"].includes(result.operation)) return "";
  const points = result.segments.flatMap(s => s.points);
  if (!points.length) return "";
  const minX = Math.min(...points.map(p => p.x)), maxX = Math.max(...points.map(p => p.x)),
    minY = Math.min(...points.map(p => p.y)), maxY = Math.max(...points.map(p => p.y));
  const dx = maxX - minX || 1, dy = maxY - minY || 1;
  const escape = escapeGraph2DPublicationText;
  return `<figure><svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escape(result.label)} sampled curve" viewBox="0 0 640 230" style="width:100%;max-height:250px"><path d="M50 10V190H620" fill="none" stroke="#475569"/>${result.segments.map(s => `<polyline points="${s.points.map(p => `${(50 + (p.x - minX) / dx * 570).toFixed(3)},${(180 - (p.y - minY) / dy * 160).toFixed(3)}`).join(" ")}" fill="none" stroke="#0f766e" stroke-width="2.5"/>`).join("")}<g font-family="sans-serif" font-size="12" fill="#172d47"><text x="50" y="210">${minX.toPrecision(4)}</text><text x="550" y="210">${maxX.toPrecision(4)}</text><text x="4" y="25">${maxY.toPrecision(4)}</text><text x="4" y="180">${minY.toPrecision(4)}</text></g></svg><figcaption>${(result.operation === "sweep" || result.operation === "sweep-metrics") ? `Horizontal parameter ${escape(result.settings.parameter)}; vertical ${result.operation === "sweep-metrics" ? escape(result.settings.sweepMetric ?? "integral") : `y at authored x=${result.settings.fixedX}`}.` : "Horizontal authored x; vertical f(x) − g(x)."} Sampled curve with gaps retained; estimated numerical behavior.</figcaption></figure>`;
};
const reportTableHtml = (result: GraphReportResult): string => {
  const escape = escapeGraph2DPublicationText, study = result.operation === "study-map" || result.operation === "convergence";
  const columns = study ? result.columns.slice(0, -1) : result.columns;
  const cell = (value: string | number | null) => escape(value === null ? "Unavailable" : typeof value === "number" ? String(Number(value.toPrecision(8))) : value);
  const diagnostics = new Map<string, number[]>();
  if (study) result.rows.forEach((row, i) => { const reason = String(row.at(-1) ?? "No additional diagnostics."); diagnostics.set(reason, [...diagnostics.get(reason) ?? [], i + 1]); });
  return `<table${study ? ' class="study-table"' : ""}><thead><tr>${columns.map(c => `<th scope="col">${escape(c)}</th>`).join("")}</tr></thead><tbody>${result.rows.map(row => `<tr>${(study ? row.slice(0, -1) : row).map(c => `<td>${cell(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>${study ? `<div class="study-notes"><p>Numeric display: 8 significant digits; saved JSON retains full numerical values. Rows are numbered in table order.</p><h3>${result.operation === "study-map" ? "Cell" : "Refinement"} diagnostics</h3><ul>${[...diagnostics].map(([reason, rows]) => `<li>Rows ${rows.join(", ")}: ${escape(reason)}</li>`).join("")}</ul></div>` : ""}`;
};
export function graphReportPublicationHtml(input: ProjectGraphReport): string {
  const report = parseProjectGraphReport(input), escape = escapeGraph2DPublicationText;
  const selected = report.results.filter(r => report.layout.resultIds.includes(r.id));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>${escape(report.layout.title)}</title><style>@page{size:A4 ${report.layout.orientation};margin:16mm}body{font:14px/1.5 system-ui;color:#172d47;max-width:1000px;margin:auto;padding:20px}img{width:100%;max-height:380px;object-fit:contain}table{border-collapse:collapse;width:100%;font-size:12px}th,td{text-align:left;padding:6px;border-bottom:1px solid #cbd5e1}section{margin:24px 0}article,figure,tr,.result-intro{break-inside:avoid}h1,h2,h3,figcaption{break-after:avoid}h2{font-size:20px;border-top:2px solid #cbd5e1;padding-top:12px}th,td{overflow-wrap:anywhere;vertical-align:top}th{min-width:3ch}td{font-variant-numeric:tabular-nums}.study-table th,.study-table td{min-width:6ch}.study-notes{font-size:11px}thead{display:table-header-group}tfoot{display:table-footer-group}figure{margin:16px 0}footer{font-size:11px;border-top:1px solid #cbd5e1;padding-top:10px}p,li{orphans:3;widows:3}code,p{overflow-wrap:anywhere}h1{font-size:28px}.annotation{white-space:pre-wrap;border-left:3px solid #2563eb;padding:12px}@media screen{html{background:#e2e8f0}body{box-sizing:border-box;background:white;max-width:100%;width:${report.layout.orientation === "portrait" ? "210mm" : "297mm"};padding:16mm;box-shadow:0 2px 16px #94a3b8}}@media print{body{padding:0;font-size:10pt}table{font-size:8pt}img{max-height:85mm}a{color:inherit}}</style></head><body><h1>${escape(report.layout.title)}</h1><p>${escape(report.name)} · ${new Date(report.createdAt).toISOString()}</p><p>Source ${escape(report.source.id)} · r${report.source.revision}<br><code>${escape(report.source.structuralHash)}</code></p><p>Declared units: x ${escape(report.units.x)} · y ${escape(report.units.y)}. No dimensional conversion is inferred.</p>${report.figure ? `<figure><img src="${report.figure}" alt="Saved Graph figure snapshot"><figcaption>Saved sampled figure; numerical results below retain their own method and settings.</figcaption></figure>` : "<p>No figure snapshot was available within the image budget.</p>"}${report.layout.annotation ? `<p class="annotation">${escape(report.layout.annotation)}</p>` : ""}${selected.map(r => `<section><div class="result-intro"><h2>${escape(r.label)}</h2><p>${escape(graphReportAlgorithmWarning(r) ? "recorded — rerun required" : r.status)} · ${escape(r.method)}</p><p>Bounds [${r.settings.min}, ${r.settings.max}], tolerance ${r.settings.tolerance}, evaluation budget ${r.settings.maxEvaluations}</p></div>${graphReportAlgorithmWarning(r) ? `<p role="note"><strong>${escape(graphReportAlgorithmWarning(r) ?? "")}</strong></p>` : ""}<ul>${r.warnings.map(w => `<li>${escape(w)}</li>`).join("")}</ul>${reportStudySvg(r)}${reportTableHtml(r)}</section>`).join("")}<footer>Read-only numerical evidence. Source changes make this report historical. Approximate results and estimated errors are not mathematical certification.</footer></body></html>`;
}

/** Exact CSV projection shared by desktop and browser report exports. Retains the
 * source and algorithm warning for historical numerical versions. */
export function graphReportCsv(results: readonly GraphReportResult[]): string {
  const rows = [["result", "source", "status", "field", "value"]]; results.forEach(r => {
        const warning = graphReportAlgorithmWarning(r), status = warning ? "recorded; rerun required" : r.status;
        r.rows.forEach(row => rows.push([r.label, r.source.structuralHash, status, r.columns.join(" / "), row.map(v => v ?? "Unavailable").join(" / ")]));
        if (["parametric-area", "parametric-length"].includes(r.operation)) rows.push([r.label, r.source.structuralHash, status, "algorithm version", r.publication?.publication.provenance.operation.algorithmVersion ?? "unverified"]);
        if (warning) rows.push([r.label, r.source.structuralHash, status, "algorithm validity", warning]);
        else if (["parametric-area", "parametric-length"].includes(r.operation)) {
          rows.push([r.label, r.source.structuralHash, status, "nonuniform validation", JSON.stringify(r.publication?.publication.summary.validation ?? null)]);
          r.publication?.publication.diagnostics.forEach(d => rows.push([r.label, r.source.structuralHash, status, `diagnostic ${d.code}`, d.message]));
        }
        if (r.operation==="parametric-singularity-loop" && r.publication) {
          rows.push([r.label,r.source.structuralHash,status,"parent event and scan link",JSON.stringify(r.settings.singularityLoop ?? null)]);
          rows.push([r.label,r.source.structuralHash,status,"measurement provenance",JSON.stringify(r.publication.publication.summary)]);
          r.publication.publication.diagnostics.forEach(d=>rows.push([r.label,r.source.structuralHash,status,`diagnostic ${d.code}`,d.message]));
        }
        if (["parametric-self-crossings", "parametric-singularities"].includes(r.operation) && r.publication) {
          if (r.operation === "parametric-singularities") {
            rows.push([r.label, r.source.structuralHash, status, "algorithm version", r.publication.publication.provenance.operation.algorithmVersion ?? "unverified"]);
            rows.push([r.label, r.source.structuralHash, status, "coverage", JSON.stringify(r.publication.publication.summary.coverage ?? null)]);
            rows.push([r.label, r.source.structuralHash, status, "event evidence", JSON.stringify(r.publication.publication.summary.events ?? [])]);
          }
          rows.push([r.label, r.source.structuralHash, status, "scan parameters", JSON.stringify(r.publication.publication.provenance.operation.parameters)]);
          r.publication.publication.diagnostics.forEach(d => rows.push([r.label, r.source.structuralHash, status, `diagnostic ${d.code}`, d.message]));
        }
        if (r.operation === "area-between" && r.publication) {
          rows.push([r.label, r.source.structuralHash, status, "area settings", JSON.stringify(r.publication.publication.provenance.operation.parameters)]);
          r.publication.publication.diagnostics.forEach(d => rows.push([r.label, r.source.structuralHash, status, `diagnostic ${d.code}`, d.message]));
        }
      });
        const csv = rows.map(row => row.map(graph2DPublicationCSVCell).join(",")).join("\r\n");
    if (new TextEncoder().encode(csv).length > 8 * 1024 * 1024) throw new RangeError("Report CSV exceeds 8 MiB. Clear computed results and use a smaller scope.");
    return csv;
}
