import { createAnalysisResultEnvelope, type AnalysisDiagnostic } from "./analysisResults";
import { structuralHash } from "./documentIdentity";
import { integrateGraph2DSimpsonCell } from "./graph2dAdaptiveSimpson";
import { graph2DCalculusSource, validateGraph2DCalculusInterval, validateGraph2DCalculusTolerance } from "./graph2dCalculusSource";
import type { Graph2DDocument } from "./graph2dDocument";
import { GRAPH2D_INTEGRAL_MAX_EVALUATIONS } from "./graph2dIntegral";
import { graph2DExpressionPossibleDomainBoundary } from "./graph2dInterval";
import type { ScientificSourceGeneration } from "./scientificJobs";

const VERSION = "4";
const METHOD = "adaptive-simpson-with-shifted-grid";
const CELLS = 128;
const GRID_SHIFT = (3 - Math.sqrt(5)) / 2;
const MAX_BRANCH_OBSERVATIONS = 64;

type RegionBranch = { kind: "crossing" | "contact" | "endpoint" | "coincident samples";
  min: number; max: number; x: number | null };

function observePairBranches(samples: ReadonlyMap<number, number | null>) {
  const points = [...samples].sort(([a], [b]) => a - b);
  const observations: RegionBranch[] = [];
  let truncated = false;
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    if (y === null) continue;
    const prior = points[i - 1];
    let observation: RegionBranch | undefined;
    if (y === 0) {
      let end = i;
      while (points[end + 1]?.[1] === 0) end++;
      const next = points[end + 1];
      if (end > i) observation = { kind: "coincident samples", min: x, max: points[end][0], x: null };
      else if (!prior || !next) observation = { kind: "endpoint", min: x, max: x, x };
      else if (prior[1] !== null && next[1] !== null) observation = {
        kind: Math.sign(prior[1]) === Math.sign(next[1]) ? "contact" : "crossing", min: prior[0], max: next[0], x,
      };
      i = end;
    } else if (prior && prior[1] !== null && prior[1] !== 0 && Math.sign(prior[1]) !== Math.sign(y)) {
      const scale = Math.max(Math.abs(y), Math.abs(prior[1]));
      const left = Math.abs(prior[1]) / scale, right = Math.abs(y) / scale;
      observation = { kind: "crossing", min: prior[0], max: x, x: prior[0] + (x - prior[0]) * (left / (left + right)) };
    }
    if (!observation) continue;
    if (observations.length === MAX_BRANCH_OBSERVATIONS) { truncated = true; break; }
    observations.push(observation);
  }
  return { observations, truncated };
}

export function analyzeGraph2DAreaBetweenFunctions(input: {
  document: Graph2DDocument;
  objectId: string;
  secondObjectId: string;
  thirdObjectId?: string;
  requested: { min: number; max: number };
  interval: { min: number; max: number };
  tolerance: number;
  maxEvaluations: number;
}) {
  const { document, objectId, secondObjectId, thirdObjectId, requested, interval, tolerance, maxEvaluations } = input;
  if (objectId === secondObjectId) throw new TypeError("Choose two distinct explicit functions.");
  const ids = thirdObjectId ? [objectId, secondObjectId, thirdObjectId] : [objectId, secondObjectId];
  if (new Set(ids).size !== ids.length) throw new TypeError("Choose distinct functions for the envelope.");
  const sources = ids.map(id => graph2DCalculusSource(document, id));
  for (const { object } of sources) validateGraph2DCalculusInterval(interval, object.domain);
  const width = interval.max - interval.min;
  validateGraph2DCalculusTolerance(tolerance);
  if (!Number.isSafeInteger(maxEvaluations) || maxEvaluations < 1 || maxEvaluations > GRAPH2D_INTEGRAL_MAX_EVALUATIONS)
    throw new RangeError("Choose 1–12000 function evaluations.");

  const started = Date.now(), diagnostics: AnalysisDiagnostic[] = [];
  const source: ScientificSourceGeneration = { documentId: document.identity.id, revision: document.identity.revision,
    structuralHash: document.identity.structuralHash, generation: document.identity.revision };
  const version = thirdObjectId ? "3" : VERSION;
  const units = document.display.axes.axisLabels;
  const coordinates = { coordinateFrame: "authored Cartesian x and y", xUnit: units?.xUnit || null, yUnit: units?.yUnit || null };
  const parameters = { objectId, secondObjectId, ...(thirdObjectId && { thirdObjectId }), ...coordinates,
    requested, interval, tolerance, maxEvaluations,
    baseCells: CELLS, gridShift: GRID_SHIFT, budgetUnit: "individual function evaluations" };
  const resultId = "graph2d.area-between." + structuralHash({ source, parameters, version }).slice(7);
  const excludes = (x: number) => sources.some(({ object: { domain } }) =>
    x === domain.min && !domain.includeMin || x === domain.max && !domain.includeMax);
  const openEndpoint = excludes(interval.min) || excludes(interval.max);
  const samples = new Map<number, number | null>();
  const envelopeSamples = new Map<number, { lower: number; upper: number }>();
  let evaluations = 0, budgetReached = false, domainIssue = openEndpoint;
  const differenceAt = (x: number) => {
    const cached = samples.get(x);
    if (cached !== undefined) return cached;
    if (evaluations + sources.length > maxEvaluations) { budgetReached = true; return null; }
    evaluations += sources.length;
    const values = sources.map(entry => entry.at(x) ?? NaN);
    let difference = values[0] - values[1];
    if (thirdObjectId) {
      const lower = Math.min(...values), upper = Math.max(...values);
      difference = upper - lower;
      if (Number.isFinite(difference)) envelopeSamples.set(x, { lower: values.indexOf(lower), upper: values.indexOf(upper) });
    }
    const value = Number.isFinite(difference) ? difference : null;
    if (value === null) domainIssue = true;
    samples.set(x, value);
    return value;
  };

  const integrate = (shift: number, signed=false) => {
    const height=(x:number)=>{
      const value=differenceAt(x);
      return value===null||signed?value:Math.abs(value);
    };
    const grid = [interval.min,
      ...Array.from({ length: shift ? CELLS : CELLS - 1 }, (_, index) =>
        interval.min + width * ((index + 1 - shift) / CELLS)),
      interval.max];
    const cellTolerance = tolerance / (3 * (grid.length - 1));
    let value = 0, error = 0;
    for (let i = 1; i < grid.length; i++) {
      const left = grid[i - 1]!, right = grid[i]!, middle = left + (right - left) / 2;
      if (!(left < middle && middle < right)) return null;
      if (sources.some(entry => graph2DExpressionPossibleDomainBoundary(
        entry.object.expression.ast, [left, right], entry.variables))) {
        domainIssue = true;
        return null;
      }
      const a = height(left), m = height(middle), b = height(right);
      if (a === null || m === null || b === null) return null;
      const cell = integrateGraph2DSimpsonCell(height, left, right, a, m, b, cellTolerance);
      if (!cell || (!signed && cell.value < 0) || !Number.isFinite(value + cell.value) || !Number.isFinite(error + cell.error)) return null;
      value += cell.value;
      error += cell.error;
    }
    return { value, error };
  };

  const primary = openEndpoint ? null : integrate(0);
  const shifted = primary ? integrate(GRID_SHIFT) : null;
  const discrepancy = primary && shifted ? Math.abs(primary.value - shifted.value) : null;
  const candidateError = primary && shifted && discrepancy !== null
    ? Math.max(primary.error, shifted.error + discrepancy) : Infinity;
  const status: "complete" | "incomplete" = candidateError <= tolerance ? "complete" : "incomplete";
  const value = status === "complete" ? primary!.value : null;
  const errorEstimate = status === "complete" ? candidateError : null;
  if (status === "incomplete") {
    const issue = openEndpoint
      ? { code: "excluded-endpoint", message: "An effective endpoint is excluded by an authored domain. Choose bounds inside the common domain." }
      : domainIssue ? { code: "domain-boundary", message: "An undefined value or possible domain boundary interrupted the measurement." }
      : budgetReached ? { code: "evaluation-limit", message: `The shared evaluation budget was exhausted after ${evaluations} function evaluations.` }
      : { code: "quadrature-unresolved", message: "Quadrature did not resolve or the two sample grids disagreed beyond tolerance." };
    diagnostics.push({ ...issue, severity: "warning" });
  }
  // Reuse cached signed heights. Both passes debit the same evaluation budget.
  const forward=value===null||thirdObjectId?null:integrate(0,true);
  const check=forward?integrate(GRID_SHIFT,true):null;
  const signedError=forward&&check?Math.max(forward.error,check.error+Math.abs(check.value-forward.value)):Infinity;
  const signed=forward&&signedError<=tolerance?forward.value:null;
  // The positive and negative parts are determined only when both integrals agree.
  const sides = signed !== null && value !== null && Math.abs(signed) - value <= signedError + errorEstimate!
    ? { firstAbove: Math.max(0, value / 2 + signed / 2), secondAbove: Math.max(0, value / 2 - signed / 2),
        errorEstimate: signedError / 2 + errorEstimate! / 2 }
    : null;
  const branches = value !== null && !thirdObjectId ? observePairBranches(samples) : { observations: [], truncated: false };
  const splits = branches.observations.flatMap(branch => branch.kind === "crossing" && branch.x !== null ? [branch.x] : []);
  const changes: { min: number; max: number }[] = [];
  if (thirdObjectId && value !== null) {
    const samples = [...envelopeSamples].sort(([a], [b]) => a - b);
    for (let i = 1; i < samples.length && changes.length < 64; i++) {
      const [min, a] = samples[i - 1], [max, b] = samples[i];
      if (a.lower !== b.lower || a.upper !== b.upper) changes.push({ min, max });
    }
  }
  const comparison={requested,interval,includeMin:!excludes(interval.min),includeMax:!excludes(interval.max),
    objectId,secondObjectId,signed,signedError:signed===null?null:signedError,sides,splits,maxEvaluations, ...coordinates,
    ...(thirdObjectId ? { thirdObjectId, envelopeChanges: changes } : { branches }),
    unresolved:value===null||(!thirdObjectId&&signed===null)?[interval]:[]};
  const publication = createAnalysisResultEnvelope({ resultId, status: status === "complete" ? "numerical" : "heuristic",
    provenance: { source, operation: { type: "graph2d.area-between", algorithm: METHOD, algorithmVersion: version, parameters },
      numericContext: { precision: { binaryBits: 53 }, tolerance: { absolute: tolerance } },
      engine: { name: "math3d-core", version }, elapsedMs: Math.max(0, Date.now() - started) },
    summary: { comparison, requested, interval, status, value, errorEstimate, evaluations, gridDiscrepancy: discrepancy },
    warnings: [thirdObjectId ? "Envelope area integrates the highest minus lowest authored ordinate. Display scales do not change the result." :
      "Area integrates the absolute vertical gap on the common authored x interval. Display scales do not change the result.",
      ...(!thirdObjectId ? ["Branch observations distinguish sign changes, sampled contacts, endpoints, and runs of coincident samples."] : []),
      "Quadrature agreement estimates error. Finite sampling can miss narrow features."],
    diagnostics, artifacts: [] });
  return { status, value, errorEstimate, evaluations, diagnostics, publication,comparison };
}
