import {
  computeVolumeIsoStatistics, computeVolumeStatistics, runVolumeAnalysis,
  type RunVolumeAnalysisOptions, type VolumeAnalysisSummary, type VolumeIsoStatistics, type VolumeStatistics,
} from "./analysis";
import type { VolumeObject, VolumeStorageRef } from "./contracts";
import { VolumeTypedArrayStore, type ManagedVolumeArray } from "./typedArrayStore";

export type VolumeAnalysisScope = "full" | "summary";
export type VolumeAnalysisInput = Omit<RunVolumeAnalysisOptions, "store" | "onProgress" | "maximumComponents" | "maximumCandidates"> & { scope?: VolumeAnalysisScope };
export type VolumeAnalysisRequest = { requestId: string; input: VolumeAnalysisInput };
type VolumeAnalysisPhaseTiming = { phase: string; durationMs: number };
type VolumeAnalysisTiming = { executionMs: number; phases: VolumeAnalysisPhaseTiming[] };
export type VolumeScalarSummary = {
  source: {
    identity: VolumeObject["identity"];
    sampledGridFingerprint: string;
    dimensions: VolumeObject["spatial"]["dimensions"];
    scalarType: "float32" | "float64";
    component?: { index: number; count: number };
    streamedRegion?: NonNullable<Extract<VolumeObject["source"], { kind: "dense-grid" }>["streamedRegion"]>;
  };
  statistics: VolumeStatistics;
  iso: VolumeIsoStatistics;
};
export type VolumeAnalysisPacket = {
  scope: "full";
  summary: VolumeAnalysisSummary;
  arrays: { ref: VolumeStorageRef; data: ManagedVolumeArray }[];
  timing: VolumeAnalysisTiming;
};
type VolumeScalarSummaryPacket = { scope: "summary"; summary: VolumeScalarSummary; timing: VolumeAnalysisTiming };
export type VolumeWorkerPacket = VolumeAnalysisPacket | VolumeScalarSummaryPacket;
export type VolumeAnalysisMessage =
  | { type: "progress"; requestId: string; progress: number; phase: string }
  | { type: "result"; requestId: string; packet: VolumeWorkerPacket }
  | { type: "error"; requestId: string; message: string };

export const VOLUME_ANALYSIS_MEMORY_LIMIT = 512 * 1024 * 1024;
export const VOLUME_ANALYSIS_METADATA_LIMIT = 25_000;

/** Conservative allocation estimate, not an observed RSS measurement. */
export function planVolumeAnalysis(input: VolumeAnalysisInput, scope = input.scope ?? "full"): number {
  const { grid } = input, count = grid.dims.reduce((product, size) => product * size, 1);
  if (!grid.dims.every(size => Number.isSafeInteger(size) && size > 0) || !Number.isSafeInteger(count) ||
      count !== grid.scalars.length || !(grid.scalars instanceof Float32Array || grid.scalars instanceof Float64Array))
    throw new Error("Volume analysis requires a valid scalar grid.");
  // Source, worker copy, exact percentile scratch, and bounded runtime overhead.
  const scalarBudget = 3 * grid.scalars.byteLength + 64 * 1024 * 1024;
  // Full adds 46 bytes/voxel for derivatives, 5 for mask/labels and 4 for the queue.
  return scalarBudget + (scope === "full" ? count * 55 : 0);
}

export function assertVolumeAnalysisMemory(input: VolumeAnalysisInput, scope = input.scope ?? "full"): void {
  if (planVolumeAnalysis(input, scope) <= VOLUME_ANALYSIS_MEMORY_LIMIT) return;
  const name = scope === "full" ? "Full Volume analysis" : "Statistics + Iso Counts";
  const suggestion = scope === "full" && planVolumeAnalysis(input, "summary") <= VOLUME_ANALYSIS_MEMORY_LIMIT
    ? "Try Statistics + Iso Counts or reduce the applied sampling dimensions."
    : "Reduce the applied sampling dimensions and retry.";
  throw new RangeError(`${name} exceeds the 512 MiB allocation budget. ${suggestion}`);
}

export function volumeAnalysisRefs(summary: VolumeAnalysisSummary): VolumeStorageRef[] {
  const d = summary.derivatives;
  return [d.gradient, d.gradientMagnitude, d.hessian, d.laplacian, d.validMask, d.boundaryMask, summary.region.mask, summary.region.labels];
}

function trackWorkerPhases(requestId: string, send: (message: VolumeAnalysisMessage) => void) {
  const started = performance.now();
  const phases: VolumeAnalysisPhaseTiming[] = [];
  let phase = "Worker setup", phaseStarted = started;
  const recordPhase = (now: number) => phases.push({ phase, durationMs: now - phaseStarted });
  return {
    progress(progress: number, nextPhase: string) {
      const now = performance.now();
      recordPhase(now);
      phase = nextPhase;
      phaseStarted = now;
      send({ type: "progress", requestId, progress, phase });
    },
    complete(): VolumeAnalysisTiming {
      const ended = performance.now();
      recordPhase(ended);
      return { executionMs: ended - started, phases };
    },
  };
}

export function executeVolumeAnalysis(request: VolumeAnalysisRequest, send: (message: VolumeAnalysisMessage) => void): VolumeAnalysisPacket {
  const timings = trackWorkerPhases(request.requestId, send);
  assertVolumeAnalysisMemory(request.input, "full");
  const store = new VolumeTypedArrayStore();
  const summary = runVolumeAnalysis({ ...request.input, store,
    maximumComponents: VOLUME_ANALYSIS_METADATA_LIMIT, maximumCandidates: VOLUME_ANALYSIS_METADATA_LIMIT,
    onProgress: timings.progress,
  });
  const arrays = volumeAnalysisRefs(summary).map(ref => ({ ref, data: store.get(ref)! }));
  return { scope: "full", summary, arrays, timing: timings.complete() };
}

export function executeVolumeScalarSummary(request: VolumeAnalysisRequest, send: (message: VolumeAnalysisMessage) => void): VolumeScalarSummaryPacket {
  const timings = trackWorkerPhases(request.requestId, send);
  const { grid, volume, isoValue = 0 } = request.input;
  assertVolumeAnalysisMemory(request.input, "summary");
  if (!Number.isFinite(isoValue)) throw new RangeError("Statistics + Iso Counts requires a finite iso level.");
  timings.progress(.05, "Computing statistics");
  const statistics = computeVolumeStatistics(grid.scalars, { valueUnits: volume.spatial.valueUnits });
  timings.progress(.65, "Measuring iso crossings");
  const iso = computeVolumeIsoStatistics(grid, isoValue);
  const denseSource = volume.source.kind === "dense-grid" ? volume.source : undefined;
  const source: VolumeScalarSummary["source"] = {
    identity: { ...volume.identity },
    sampledGridFingerprint: volume.provenance.sampledGridFingerprint,
    dimensions: [...grid.dims],
    scalarType: grid.scalars instanceof Float64Array ? "float64" : "float32",
    component: denseSource?.selectedComponent !== undefined && denseSource.sourceComponents !== undefined
      ? { index: denseSource.selectedComponent, count: denseSource.sourceComponents } : undefined,
    streamedRegion: denseSource?.streamedRegion,
  };
  return { scope: "summary", summary: { source, statistics, iso }, timing: timings.complete() };
}

export function isVolumeScalarSummaryCurrent(summary: VolumeScalarSummary, volume: VolumeObject, isoValue: number): boolean {
  return volume.state === "current" &&
    summary.source.identity.key === volume.identity.key &&
    summary.source.sampledGridFingerprint === volume.provenance.sampledGridFingerprint &&
    summary.iso.isoValue === isoValue;
}

/** Validate the entire packet before binding any worker-owned arrays. */
export function installVolumeAnalysis(packet: VolumeAnalysisPacket, store: VolumeTypedArrayStore, owned: Set<string>): void {
  const refs = volumeAnalysisRefs(packet.summary), seen = new Set<string>();
  if (packet.arrays.length !== refs.length) throw new Error("Incomplete Volume analysis fields.");
  for (let i = 0; i < refs.length; i++) {
    const { ref, data } = packet.arrays[i];
    if (ref.handle !== refs[i].handle || seen.has(ref.handle) || store.has(ref.handle) ||
        ref.byteLength !== data.byteLength || ref.elementCount !== data.length)
      throw new Error("Invalid Volume analysis field payload.");
    seen.add(ref.handle);
  }
  for (const { ref, data } of packet.arrays) { store.bind(ref.handle, ref, data); owned.add(ref.handle); }
}

/** History stores scalar receipts; retain dense fields only while entries reference them. */
export function pruneVolumeAnalysisArrays(store: VolumeTypedArrayStore, owned: Set<string>, payloads: unknown[]): void {
  const retained = new Set<string>();
  const visit = (value: unknown) => {
    if (!value || typeof value !== "object" || ArrayBuffer.isView(value)) return;
    if ("handle" in value && typeof value.handle === "string") retained.add(value.handle);
    else for (const entry of Object.values(value)) visit(entry);
  };
  payloads.forEach(visit);
  for (const handle of owned) if (!retained.has(handle)) { store.release(handle, handle); owned.delete(handle); }
}
