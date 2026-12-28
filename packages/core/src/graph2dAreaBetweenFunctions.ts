import { createAnalysisResultEnvelope, type AnalysisDiagnostic } from "./analysisResults";
import { structuralHash } from "./documentIdentity";
import { integrateGraph2DSimpsonCell } from "./graph2dAdaptiveSimpson";
import { graph2DCalculusSource, validateGraph2DCalculusInterval, validateGraph2DCalculusTolerance } from "./graph2dCalculusSource";
import type { Graph2DDocument } from "./graph2dDocument";
import { GRAPH2D_INTEGRAL_MAX_EVALUATIONS } from "./graph2dIntegral";
import { graph2DExpressionPossibleDomainBoundary } from "./graph2dInterval";
import type { ScientificSourceGeneration } from "./scientificJobs";

const VERSION = "2";
const METHOD = "adaptive-simpson-with-shifted-grid";
const CELLS = 128;
const GRID_SHIFT = (3 - Math.sqrt(5)) / 2;

export function analyzeGraph2DAreaBetweenFunctions(input: {
  document: Graph2DDocument;
  objectId: string;
  secondObjectId: string;
  requested: { min: number; max: number };
  interval: { min: number; max: number };
  tolerance: number;
  maxEvaluations: number;
}) {
  const { document, objectId, secondObjectId, requested, interval, tolerance, maxEvaluations } = input;
  const first = graph2DCalculusSource(document, objectId), second = graph2DCalculusSource(document, secondObjectId);
  if (objectId === secondObjectId) throw new TypeError("Choose two distinct explicit functions.");
  const width = validateGraph2DCalculusInterval(interval, first.object.domain);
  validateGraph2DCalculusInterval(interval, second.object.domain);
  validateGraph2DCalculusTolerance(tolerance);
  if (!Number.isSafeInteger(maxEvaluations) || maxEvaluations < 1 || maxEvaluations > GRAPH2D_INTEGRAL_MAX_EVALUATIONS)
    throw new RangeError("Choose 1–12000 function evaluations.");

  const started = Date.now(), diagnostics: AnalysisDiagnostic[] = [];
  const source: ScientificSourceGeneration = { documentId: document.identity.id, revision: document.identity.revision,
    structuralHash: document.identity.structuralHash, generation: document.identity.revision };
  const parameters = { objectId, secondObjectId, requested, interval, tolerance, maxEvaluations,
    baseCells: CELLS, gridShift: GRID_SHIFT, budgetUnit: "individual function evaluations" };
  const resultId = "graph2d.area-between." + structuralHash({ source, parameters, version: VERSION }).slice(7);
  const excludes = (x: number) => [first, second].some(({ object: { domain } }) =>
    x === domain.min && !domain.includeMin || x === domain.max && !domain.includeMax);
  const openEndpoint = excludes(interval.min) || excludes(interval.max);
  const samples = new Map<number, number | null>();
  let evaluations = 0, budgetReached = false, domainIssue = openEndpoint;
  const differenceAt = (x: number) => {
    const cached = samples.get(x);
    if (cached !== undefined) return cached;
    if (evaluations + 2 > maxEvaluations) { budgetReached = true; return null; }
    evaluations += 2;
    const a = first.at(x), b = second.at(x);
    const difference = a === null || b === null ? NaN : a - b;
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
      if ([first, second].some(entry => graph2DExpressionPossibleDomainBoundary(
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
      ? { code: "excluded-endpoint", message: "An effective endpoint is excluded by an authored domain. Choose bounds inside both domains." }
      : domainIssue ? { code: "domain-boundary", message: "An undefined value or possible domain boundary interrupted the measurement." }
      : budgetReached ? { code: "evaluation-limit", message: `The shared evaluation budget was exhausted after ${evaluations} function evaluations.` }
      : { code: "quadrature-unresolved", message: "Quadrature did not resolve or the two sample grids disagreed beyond tolerance." };
    diagnostics.push({ ...issue, severity: "warning" });
  }
  // Reuse cached signed heights. Both passes debit the same evaluation budget.
  const forward=value===null?null:integrate(0,true);
  const check=forward?integrate(GRID_SHIFT,true):null;
  const signedError=forward&&check?Math.max(forward.error,check.error+Math.abs(check.value-forward.value)):Infinity;
  const signed=forward&&signedError<=tolerance?forward.value:null;
  // The positive and negative parts are determined only when both integrals agree.
  const sides = signed !== null && value !== null && Math.abs(signed) - value <= signedError + errorEstimate!
    ? { firstAbove: Math.max(0, value / 2 + signed / 2), secondAbove: Math.max(0, value / 2 - signed / 2),
        errorEstimate: signedError / 2 + errorEstimate! / 2 }
    : null;
  const splits:number[]=[];
  if(value!==null){
    const points=[...samples.entries()].sort(([a],[b])=>a-b);
    for(let i=1;i<points.length&&splits.length<64;i++){
      const [x,y]=points[i]!,[a,b]=points[i-1]!;
      if(y===null||b===null)continue;
      if (y !== 0 && b !== 0 && Math.sign(y) !== Math.sign(b)) {
        const height = Math.max(Math.abs(y), Math.abs(b));
        const left = Math.abs(b) / height, right = Math.abs(y) / height;
        splits.push(a + (x - a) * (left / (left + right)));
      }
      else if(y===0&&b!==0&&x<interval.max)splits.push(x);
    }
  }
  const comparison={requested,interval,includeMin:!excludes(interval.min),includeMax:!excludes(interval.max),
    objectId,secondObjectId,signed,signedError:signed===null?null:signedError,sides,splits,maxEvaluations,
    unresolved:value===null||signed===null?[interval]:[]};
  const publication = createAnalysisResultEnvelope({ resultId, status: status === "complete" ? "numerical" : "heuristic",
    provenance: { source, operation: { type: "graph2d.area-between", algorithm: METHOD, algorithmVersion: VERSION, parameters },
      numericContext: { precision: { binaryBits: 53 }, tolerance: { absolute: tolerance } },
      engine: { name: "math3d-core", version: VERSION }, elapsedMs: Math.max(0, Date.now() - started) },
    summary: { comparison, requested, interval, status, value, errorEstimate, evaluations, gridDiscrepancy: discrepancy },
    warnings: ["Area integrates the absolute vertical gap on the common authored x interval.",
      "Quadrature agreement estimates error. Finite sampling can miss narrow features."],
    diagnostics, artifacts: [] });
  return { status, value, errorEstimate, evaluations, diagnostics, publication,comparison };
}
