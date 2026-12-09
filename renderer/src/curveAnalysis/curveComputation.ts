import { fitSplineToPointsSteps } from "@math3d/core/geometry/curve-core/spline/splineFit";
import { packSplineFitResult } from "./splineFitArtifact";
import type { CurveDependency } from "./contracts";

export type CurveWorkerOperation = "sampling" | "differential-field" | "diagnostics" | "intersections" | "spline-fit" | "derived-operation";
/** Legacy operation IDs are retained for saved-job compatibility; labels state the actual algorithm. */
export const CURVE_WORKER_OPERATION_LABELS: Record<CurveWorkerOperation, string> = {
  sampling: "Resample recorded polyline", "differential-field": "Sampled first/second differences",
  diagnostics: "Recorded-sample diagnostics", intersections: "3D segment proximity",
  "spline-fit": "Fit B-spline with measured residuals", "derived-operation": "Translate along Y",
};
export const CURVE_WORKER_INTERSECTION_LIMIT = 4096;
export type CurveWorkloadClass = "1k" | "10k" | "100k" | "high-curvature" | "many-control-points";
export type CurveComputationState = "ready" | "cached" | "cancelled" | "timed-out" | "failed" | "stale-rejected";
export type CurveWorkerRequest = {
  requestId: string;
  operation: CurveWorkerOperation;
  curveId: string;
  curveRevision: number;
  curveFingerprint: string;
  dependencies: readonly CurveDependency[];
  backendVersion: string;
  tolerance: number;
  targetCount: number;
  workload: CurveWorkloadClass;
  positions: Float64Array;
  parameterValues?: Float64Array;
  inputFingerprint?: string;
  parameters?: Readonly<Record<string, number | string | boolean>>;
  consumers: readonly ("viewport" | "plots" | "probes" | "diagnostics" | "derived" | "curve-mesh")[];
};
export type CurveWorkerProgress = { type: "progress"; requestId: string; curveRevision: number; fraction: number; phase: string; previewLabel?: "coarse-preview"; preview?: Float64Array };
export type CurveWorkerSuccess = { type: "result"; requestId: string; curveRevision: number; output: Float64Array; statistics: Readonly<Record<string, number | string | boolean>>; warnings: string[]; runtimeMs: number };
export type CurveWorkerFailure = { type: "error"; requestId: string; curveRevision: number; code: string; message: string; retryable: boolean; detail: string };
export type CurveWorkerInbound = { type: "run"; request: CurveWorkerRequest } | { type: "cancel"; requestId: string };
export type CurveWorkerOutbound = CurveWorkerProgress | CurveWorkerSuccess | CurveWorkerFailure;

export type CurvePerformanceBudget = {
  workload: CurveWorkloadClass;
  maximumSamples: number;
  chunkSize: number;
  timeoutMs: number;
  maximumTransferBytes: number;
  maximumControlPoints: number;
};
export const CURVE_PERFORMANCE_BUDGETS: Readonly<Record<CurveWorkloadClass, CurvePerformanceBudget>> = {
  "1k": { workload: "1k", maximumSamples: 1_000, chunkSize: 256, timeoutMs: 5_000, maximumTransferBytes: 1_000_000, maximumControlPoints: 256 },
  "10k": { workload: "10k", maximumSamples: 10_000, chunkSize: 1_024, timeoutMs: 15_000, maximumTransferBytes: 4_000_000, maximumControlPoints: 2_000 },
  "100k": { workload: "100k", maximumSamples: 100_000, chunkSize: 4_096, timeoutMs: 45_000, maximumTransferBytes: 16_000_000, maximumControlPoints: 10_000 },
  "high-curvature": { workload: "high-curvature", maximumSamples: 100_000, chunkSize: 2_048, timeoutMs: 45_000, maximumTransferBytes: 16_000_000, maximumControlPoints: 4_000 },
  "many-control-points": { workload: "many-control-points", maximumSamples: 100_000, chunkSize: 4_096, timeoutMs: 45_000, maximumTransferBytes: 16_000_000, maximumControlPoints: 25_000 },
};
export const CURVE_OUTPUT_LIMITS = { renderPoints: 4_096, plotPoints: 2_048, frameGlyphs: 512, serializedBytes: 2_000_000, cacheBytes: 64_000_000, transferBytes: 16_000_000 } as const;

const stable = (value: unknown): string => {
  if (value == null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => `${JSON.stringify(key)}:${stable(entry)}`).join(",")}}`;
};
export const curveWorkerInputFingerprint = (positions: Float64Array, parameters?: Float64Array): string => {
  let output = 2166136261;
  for (const array of parameters ? [positions, parameters] : [positions]) {
    const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
    for (const byte of bytes) output = Math.imul(output ^ byte, 16777619);
    output = Math.imul(output ^ bytes.length, 16777619);
  }
  return (output >>> 0).toString(36);
};
const hash = (value: string) => { let output = 2166136261; for (let index = 0; index < value.length; index += 1) output = Math.imul(output ^ value.charCodeAt(index), 16777619); return (output >>> 0).toString(36); };
export const curveDependencyCacheKey = (request: Omit<CurveWorkerRequest, "requestId" | "positions" | "consumers">) => hash(stable({ curveId: request.curveId, curveRevision: request.curveRevision, curveFingerprint: request.curveFingerprint, operation: request.operation, inputFingerprint: request.inputFingerprint, parameters: request.parameters ?? {}, tolerance: request.tolerance, targetCount: request.targetCount, workload: request.workload, dependencies: [...request.dependencies].map((dependency) => ({ ...dependency })).sort((a, b) => `${a.module}:${a.objectId}:${a.revision}`.localeCompare(`${b.module}:${b.objectId}:${b.revision}`)), backendVersion: request.backendVersion }));

export type CurveComputationArtifact = { artifactId: string; cacheKey: string; state: CurveComputationState; operation: CurveWorkerOperation; curveId: string; curveRevision: number; output: Float64Array; statistics: Readonly<Record<string, number | string | boolean>>; warnings: string[]; runtimeMs: number; consumers: CurveWorkerRequest["consumers"]; createdAt: number; failure?: { code: string; message: string; retryable: boolean; detail: string } };
type CacheEntry = { artifact: CurveComputationArtifact; bytes: number; lastUsed: number };
export class CurveDependencyCache {
  private readonly entries = new Map<string, CacheEntry>();
  private bytes = 0;
  readonly maximumBytes: number;
  constructor(maximumBytes = CURVE_OUTPUT_LIMITS.cacheBytes) { this.maximumBytes = maximumBytes; }
  get byteLength() { return this.bytes; }
  get size() { return this.entries.size; }
  get(key: string, consumers: CurveWorkerRequest["consumers"]): CurveComputationArtifact | null {
    const entry = this.entries.get(key); if (!entry) return null; entry.lastUsed = Date.now();
    const merged = [...new Set([...entry.artifact.consumers, ...consumers])] as CurveWorkerRequest["consumers"][number][];
    entry.artifact = { ...entry.artifact, state: "cached", consumers: merged }; return entry.artifact;
  }
  set(key: string, artifact: CurveComputationArtifact) {
    const bytes = artifact.output.byteLength + stable(artifact.statistics).length * 2 + artifact.warnings.join("").length * 2;
    if (bytes > this.maximumBytes) return;
    const previous = this.entries.get(key); if (previous) this.bytes -= previous.bytes;
    this.entries.set(key, { artifact, bytes, lastUsed: Date.now() }); this.bytes += bytes;
    while (this.bytes > this.maximumBytes) { const oldest = [...this.entries.entries()].sort((a, b) => a[1].lastUsed - b[1].lastUsed)[0]; if (!oldest) break; this.entries.delete(oldest[0]); this.bytes -= oldest[1].bytes; }
  }
  clear() { this.entries.clear(); this.bytes = 0; }
};

const yieldThread = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const pointCount = (positions: Float64Array) => Math.floor(positions.length / 3);
const copyPoint = (positions: Float64Array, index: number, output: number[]) => output.push(positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]);
const resample = async (request: CurveWorkerRequest, emit: (progress: CurveWorkerProgress) => void, cancelled: () => boolean) => {
  const sourceCount = pointCount(request.positions); const target = Math.max(2, request.targetCount); const output = new Float64Array(target * 3); const budget = CURVE_PERFORMANCE_BUDGETS[request.workload];
  for (let index = 0; index < target; index += 1) {
    if (cancelled()) throw new DOMException("Cancelled", "AbortError"); const source = (sourceCount - 1) * index / Math.max(1, target - 1); const left = Math.floor(source); const right = Math.min(sourceCount - 1, left + 1); const u = source - left;
    for (let axis = 0; axis < 3; axis += 1) output[index * 3 + axis] = request.positions[left * 3 + axis] + (request.positions[right * 3 + axis] - request.positions[left * 3 + axis]) * u;
    if (index > 0 && index % budget.chunkSize === 0) { emit({ type: "progress", requestId: request.requestId, curveRevision: request.curveRevision, fraction: index / target, phase: "sampling" }); await yieldThread(); }
  }
  return { output, statistics: { sourceCount, sampleCount: target } };
};
const differential = async (request: CurveWorkerRequest, emit: (progress: CurveWorkerProgress) => void, cancelled: () => boolean) => {
  const count = pointCount(request.positions), output = new Float64Array(count * 6), budget = CURVE_PERFORMANCE_BUDGETS[request.workload];
  output.fill(NaN);
  const ts = request.parameterValues ?? Float64Array.from({ length: count }, (_, i) => i);
  if (ts.length !== count || ts.some((t, i) => !Number.isFinite(t) || i > 0 && t <= ts[i - 1])) throw new Error("Differential samples require one strictly increasing finite parameter per position.");
  for (let i = 0; i < count; i++) {
    if (cancelled()) throw new DOMException("Cancelled", "AbortError");
    const left = Math.max(0, Math.min(count - 3, i - 1));
    if (count >= 3) {
      const ids = [left, left + 1, left + 2], x = ts[i];
      for (let axis = 0; axis < 3; axis++) {
        let d1 = 0, d2 = 0;
        for (let j = 0; j < 3; j++) {
          const k = (j + 1) % 3, l = (j + 2) % 3;
          const denominator = (ts[ids[j]] - ts[ids[k]]) * (ts[ids[j]] - ts[ids[l]]);
          const value = request.positions[ids[j] * 3 + axis];
          d1 += value * (2 * x - ts[ids[k]] - ts[ids[l]]) / denominator;
          d2 += value * 2 / denominator;
        }
        output[i * 6 + axis] = d1; output[i * 6 + 3 + axis] = d2;
      }
    } else if (count === 2) for (let axis = 0; axis < 3; axis++) output[i * 6 + axis] = (request.positions[3 + axis] - request.positions[axis]) / (ts[1] - ts[0]);
    if (i > 0 && i % budget.chunkSize === 0) { emit({ type: "progress", requestId: request.requestId, curveRevision: request.curveRevision, fraction: i / count, phase: "differential-field" }); await yieldThread(); }
  }
  return { output, statistics: { sampleCount: count, componentsPerSample: 6, parameterBasis: request.parameterValues ? "provided parameter" : "sample index" } };
};

const diagnostics = (request: CurveWorkerRequest) => { let invalid = 0; let zeroSegments = 0; const count = pointCount(request.positions); for (const value of request.positions) if (!Number.isFinite(value)) invalid += 1; for (let index = 1; index < count; index += 1) if (Math.hypot(request.positions[index * 3] - request.positions[(index - 1) * 3], request.positions[index * 3 + 1] - request.positions[(index - 1) * 3 + 1], request.positions[index * 3 + 2] - request.positions[(index - 1) * 3 + 2]) <= request.tolerance) zeroSegments += 1; return { output: new Float64Array([invalid, zeroSegments]), statistics: { invalidValues: invalid, zeroSegments, sampleCount: count } }; };
// Closest-point segment test in world coordinates; an XY crossing alone is not a 3D intersection.
const intersections = async (request: CurveWorkerRequest, emit: (progress: CurveWorkerProgress) => void, cancelled: () => boolean) => {
  const count = pointCount(request.positions), found: number[] = [];
  if (count - 1 > CURVE_WORKER_INTERSECTION_LIMIT) throw new Error(`Intersection input exceeds the ${CURVE_WORKER_INTERSECTION_LIMIT}-segment budget.`);
  const p = (i: number) => [request.positions[i * 3], request.positions[i * 3 + 1], request.positions[i * 3 + 2]];
  const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i]);
  const dot = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + v * b[i], 0);
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const limit = Math.floor((Math.min(CURVE_PERFORMANCE_BUDGETS[request.workload].maximumTransferBytes, CURVE_OUTPUT_LIMITS.transferBytes) - request.positions.byteLength - (request.parameterValues?.byteLength ?? 0)) / 24);
  const closed = Math.hypot(...sub(p(0), p(count - 1))) <= request.tolerance;
  for (let a = 0; a < count - 1; a++) {
    if (cancelled()) throw new DOMException("Cancelled", "AbortError");
    const start = p(a), end = p(a + 1), u = sub(end, start), uu = dot(u, u);
    for (let b = a + 2; b < count - 1; b++) {
      if (closed && a === 0 && b === count - 2) continue;
      const other = p(b), otherEnd = p(b + 1);
      // Broad phase avoids arithmetic on obviously disjoint or invalid segments.
      if (![...start, ...end, ...other, ...otherEnd].every(Number.isFinite) || start.some((v, axis) =>
        Math.max(v, end[axis]) + request.tolerance < Math.min(other[axis], otherEnd[axis])
        || Math.max(other[axis], otherEnd[axis]) + request.tolerance < Math.min(v, end[axis]))) continue;
      const v = sub(otherEnd, other), w = sub(start, other), vv = dot(v, v), uv = dot(u, v), uw = dot(u, w), vw = dot(v, w);
      let s = 0, t = 0;
      if (uu === 0) t = vv === 0 ? 0 : clamp(vw / vv);
      else if (vv === 0) s = clamp(-uw / uu);
      else {
        const denominator = uu * vv - uv * uv;
        s = denominator > Number.EPSILON * uu * vv ? clamp((uv * vw - uw * vv) / denominator) : 0;
        t = (uv * s + vw) / vv;
        if (t < 0) { t = 0; s = clamp(-uw / uu); }
        else if (t > 1) { t = 1; s = clamp((uv - uw) / uu); }
      }
      const left = start.map((value, axis) => value + s * u[axis]), right = other.map((value, axis) => value + t * v[axis]);
      if (Math.hypot(...sub(left, right)) <= request.tolerance) {
        if (found.length / 3 >= limit) throw new Error("Intersection output exceeds the reviewed transfer budget.");
        found.push(...left.map((value, axis) => (value + right[axis]) / 2));
      }
    }
    if (a > 0 && a % 16 === 0) { emit({ type: "progress", requestId: request.requestId, curveRevision: request.curveRevision, fraction: a / count, phase: "intersections" }); await yieldThread(); }
  }
  return { output: Float64Array.from(found), statistics: { sampleCount: count, intersections: found.length / 3, method: "3D segment proximity within tolerance" } };
};

const splineFit = async (request: CurveWorkerRequest, emit: (progress: CurveWorkerProgress) => void, cancelled: () => boolean) => {
  const count = pointCount(request.positions), dimension = Number(request.parameters?.dimension ?? 3);
  if (dimension !== 2 && dimension !== 3) throw new Error("Fit dimension must be two or three.");
  const points = Array.from({ length: count }, (_, i) => dimension === 2 ? { x: request.positions[i * 3], y: request.positions[i * 3 + 1] }
    : { x: request.positions[i * 3], y: request.positions[i * 3 + 1], z: request.positions[i * 3 + 2] });
  const parameters = request.parameterValues ? Array.from(request.parameterValues) : undefined;
  const domainMax = Number(request.parameters?.domainMax), closed = request.parameters?.closed === true;
  let closureSampleAdded = false;
  if (closed && parameters && Number.isFinite(domainMax) && parameters[parameters.length - 1] < domainMax) {
    points.push({ ...points[0] }); parameters.push(domainMax); closureSampleAdded = true;
  } else if (closed && !parameters && Math.hypot(points[0].x - points.at(-1)!.x, points[0].y - points.at(-1)!.y,
    ("z" in points[0] ? Number(points[0].z) : 0) - ("z" in points.at(-1)! ? Number(points.at(-1)!.z) : 0)) > 0) {
    points.push({ ...points[0] }); closureSampleAdded = true;
  }
  const steps = fitSplineToPointsSteps(points, { id: `${request.curveId}:spline-fit`, name: "Fitted B-spline", dimension,
    parameters, degree: request.parameters?.degree == null ? undefined : Number(request.parameters.degree),
    controlPoints: request.parameters?.controlPoints == null ? undefined : Number(request.parameters.controlPoints),
    tolerance: request.tolerance, closed });
  let step = steps.next();
  while (!step.done) {
    if (cancelled()) throw new DOMException("Cancelled", "AbortError");
    emit({ type: "progress", requestId: request.requestId, curveRevision: request.curveRevision,
      fraction: 0.02 + 0.96 * step.value.fraction, phase: step.value.phase });
    await yieldThread(); step = steps.next();
  }
  if (cancelled()) throw new DOMException("Cancelled", "AbortError");
  const packed = packSplineFitResult(step.value);
  if (packed.output.byteLength + request.positions.byteLength + (request.parameterValues?.byteLength ?? 0) > Math.min(CURVE_OUTPUT_LIMITS.transferBytes, CURVE_PERFORMANCE_BUDGETS[request.workload].maximumTransferBytes)) throw new Error("Spline fit output exceeds the transfer budget.");
  return { ...packed, statistics: { ...packed.statistics, originalSampleCount: count, closureSampleAdded } };
};

const derived = (request: CurveWorkerRequest) => {
  if (request.parameters?.operation && !["translate-y", "offset"].includes(String(request.parameters.operation))) throw new Error("Only Y translation is supported by this sampled operation.");
  const offset = Number(request.parameters?.offset ?? 0.1);
  if (!Number.isFinite(offset)) throw new Error("Translation distance must be finite.");
  const output = new Float64Array(request.positions);
  for (let i = 0; i < pointCount(output); i++) output[i * 3 + 1] += offset;
  return { output, statistics: { sampleCount: pointCount(output), operation: "translate-y", offset } };
};

export const executeCurveWorkerRequest = async (request: CurveWorkerRequest, emit: (progress: CurveWorkerProgress) => void, cancelled: () => boolean): Promise<CurveWorkerSuccess> => {
  if (!(request.operation in CURVE_WORKER_OPERATION_LABELS)) throw new Error("Unsupported Curve worker operation.");
  const started = performance.now(); const budget = CURVE_PERFORMANCE_BUDGETS[request.workload]; const transferBytes = request.positions.byteLength + (request.parameterValues?.byteLength ?? 0) + Math.max(request.targetCount, pointCount(request.positions)) * 6 * 8;
  if (!Number.isSafeInteger(request.targetCount) || request.targetCount < 2 || request.positions.length % 3 !== 0 || pointCount(request.positions) < 2) throw new Error("Curve worker requires at least two positions and an integer target count.");
  if (!(request.tolerance > 0) || !Number.isFinite(request.tolerance)) throw new Error("Curve worker tolerance must be positive and finite.");
  if (["sampling", "spline-fit", "derived-operation"].includes(request.operation) && request.positions.some(value => !Number.isFinite(value))) throw new Error("This operation requires finite recorded positions; inspect diagnostics for invalid gaps.");
  if (pointCount(request.positions) > budget.maximumSamples) throw new Error(`Input exceeds ${request.workload} sample budget ${budget.maximumSamples}.`);
  if (request.targetCount > budget.maximumSamples) throw new Error(`Target ${request.targetCount} exceeds ${request.workload} budget ${budget.maximumSamples}.`);
  if (transferBytes > Math.min(budget.maximumTransferBytes, CURVE_OUTPUT_LIMITS.transferBytes)) throw new Error(`Transfer ${transferBytes} bytes exceeds budget ${budget.maximumTransferBytes}.`);
  const previewCount = Math.min(256, pointCount(request.positions)); const preview = new Float64Array(previewCount * 3); for (let index = 0; index < previewCount; index += 1) { const source = Math.round((pointCount(request.positions) - 1) * index / Math.max(1, previewCount - 1)); preview.set(request.positions.subarray(source * 3, source * 3 + 3), index * 3); }
  emit({ type: "progress", requestId: request.requestId, curveRevision: request.curveRevision, fraction: 0.02, phase: "coarse preview", previewLabel: "coarse-preview", preview });
  const result = request.operation === "sampling" ? await resample(request, emit, cancelled) : request.operation === "differential-field" ? await differential(request, emit, cancelled) : request.operation === "diagnostics" ? diagnostics(request) : request.operation === "intersections" ? await intersections(request, emit, cancelled) : request.operation === "spline-fit" ? await splineFit(request, emit, cancelled) : derived(request);
  emit({ type: "progress", requestId: request.requestId, curveRevision: request.curveRevision, fraction: 1, phase: "publishing" });
  return { type: "result", requestId: request.requestId, curveRevision: request.curveRevision, output: result.output, statistics: result.statistics, warnings: [...("warnings" in result ? result.warnings : []), request.operation === "sampling" ? "Resamples recorded polyline positions; increasing the count does not independently evaluate or refine the source curve."
    : request.operation === "differential-field" ? (request.parameterValues ? "Finite differences of recorded samples; no analytic derivative or error-bound claim." : "Differences are with respect to sample index because source parameters were not provided.")
    : request.operation === "spline-fit" ? "Spline residuals are measured at recorded sample parameters; no global error bound is claimed."
    : request.operation === "derived-operation" ? "Y translation of recorded positions; this is not a geometric normal offset."
    : request.operation === "intersections" ? "Sampled 3D segment proximity candidates within tolerance; finite sampling does not prove source-curve intersections." : "Diagnostics inspect recorded positions only."], runtimeMs: Math.max(0, performance.now() - started) };
};

export const decimateCurveArtifact = (positions: Float64Array, purpose: "render" | "plot" | "glyph") => { const maximum = purpose === "render" ? CURVE_OUTPUT_LIMITS.renderPoints : purpose === "plot" ? CURVE_OUTPUT_LIMITS.plotPoints : CURVE_OUTPUT_LIMITS.frameGlyphs; const count = pointCount(positions); if (count <= maximum) return new Float64Array(positions); const output = new Float64Array(maximum * 3); for (let index = 0; index < maximum; index += 1) { const source = Math.round((count - 1) * index / Math.max(1, maximum - 1)); output.set(positions.subarray(source * 3, source * 3 + 3), index * 3); } return output; };
