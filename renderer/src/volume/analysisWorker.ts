import { runVolumeAnalysis, type RunVolumeAnalysisOptions, type VolumeAnalysisSummary } from "./analysis";
import type { VolumeStorageRef } from "./contracts";
import { VolumeTypedArrayStore, type ManagedVolumeArray } from "./typedArrayStore";

export type VolumeAnalysisInput = Omit<RunVolumeAnalysisOptions, "store" | "onProgress" | "maximumComponents" | "maximumCandidates">;
export type VolumeAnalysisRequest = { requestId: string; input: VolumeAnalysisInput };
type VolumeAnalysisPhaseTiming = { phase: string; durationMs: number };
export type VolumeAnalysisPacket = {
  summary: VolumeAnalysisSummary;
  arrays: { ref: VolumeStorageRef; data: ManagedVolumeArray }[];
  timing: { executionMs: number; phases: VolumeAnalysisPhaseTiming[] };
};
export type VolumeAnalysisMessage =
  | { type: "progress"; requestId: string; progress: number; phase: string }
  | { type: "result"; requestId: string; packet: VolumeAnalysisPacket }
  | { type: "error"; requestId: string; message: string };

export const VOLUME_ANALYSIS_MEMORY_LIMIT = 512 * 1024 * 1024;
export const VOLUME_ANALYSIS_METADATA_LIMIT = 25_000;

/** Conservative allocation estimate, not an observed RSS measurement. */
export function planVolumeAnalysis(input: VolumeAnalysisInput): number {
  const { grid } = input, count = grid.dims.reduce((product, size) => product * size, 1);
  if (!grid.dims.every(size => Number.isSafeInteger(size) && size > 0) || !Number.isSafeInteger(count) ||
      count !== grid.scalars.length || !(grid.scalars instanceof Float32Array || grid.scalars instanceof Float64Array))
    throw new Error("Full Volume analysis requires a valid scalar grid.");
  // 46 bytes/voxel derivatives, 5 mask/labels, 4 queue, exact percentile scratch,
  // both source and worker input, plus bounded component/candidate objects.
  return 2 * grid.scalars.byteLength + count * (55 + grid.scalars.BYTES_PER_ELEMENT) + 64 * 1024 * 1024;
}

export function assertVolumeAnalysisMemory(input: VolumeAnalysisInput): void {
  if (planVolumeAnalysis(input) > VOLUME_ANALYSIS_MEMORY_LIMIT)
    throw new RangeError("Full Volume analysis exceeds the 512 MiB allocation budget. Reduce the applied sampling dimensions and retry.");
}

export function volumeAnalysisRefs(summary: VolumeAnalysisSummary): VolumeStorageRef[] {
  const d = summary.derivatives;
  return [d.gradient, d.gradientMagnitude, d.hessian, d.laplacian, d.validMask, d.boundaryMask, summary.region.mask, summary.region.labels];
}

export function executeVolumeAnalysis(request: VolumeAnalysisRequest, send: (message: VolumeAnalysisMessage) => void): VolumeAnalysisPacket {
  const started = performance.now();
  assertVolumeAnalysisMemory(request.input);
  const store = new VolumeTypedArrayStore();
  const phases: VolumeAnalysisPhaseTiming[] = [];
  let phase = "Worker setup", phaseStarted = started;
  const recordPhase = (now: number) => phases.push({ phase, durationMs: now - phaseStarted });
  const summary = runVolumeAnalysis({ ...request.input, store,
    maximumComponents: VOLUME_ANALYSIS_METADATA_LIMIT, maximumCandidates: VOLUME_ANALYSIS_METADATA_LIMIT,
    onProgress: (progress, nextPhase) => {
      const now = performance.now();
      recordPhase(now);
      phase = nextPhase;
      phaseStarted = now;
      send({ type: "progress", requestId: request.requestId, progress, phase });
    },
  });
  const arrays = volumeAnalysisRefs(summary).map(ref => ({ ref, data: store.get(ref)! }));
  const ended = performance.now();
  // The final phase contains iso crossings and binding the result fields.
  recordPhase(ended);
  return { summary, arrays, timing: { executionMs: ended - started, phases } };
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
