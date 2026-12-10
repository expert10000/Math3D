import { afterEach, describe, expect, it, vi } from "vitest";
import { createInProcessScientificJobService } from "@math3d/kernel";
import { canonicalJsonByteLength, type CanonicalJsonValue, type ScientificSourceGeneration } from "@math3d/core";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { analyzeGeometryTopologySnapshot } from "./adapters";
import { analyzeRevisionedMeshTopologyHandoff, createRevisionedMeshTopologyHandoff } from "./meshSnapshotHandoff";
import { createTopologySnapshotJobAdapter, createTopologySnapshotJobRequest, type TopologySnapshotWorker } from "./snapshotAnalysisJob";
import { executeTopologySnapshotPayload, prepareTopologySnapshotPayload, topologySnapshotSource, type TopologySnapshotInput } from "./snapshotAnalysisOperation";

const mesh = (): SurfaceMeshData => ({ label: "Tetrahedron", positions: new Float32Array(12),
  indices: new Uint32Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]), source: { kind: "polyhedronPreset", id: "tetra" } });
const input = (): TopologySnapshotInput => ({ kind: "Mesh", input: { mesh: mesh(), sourceObjectId: "mesh:tetra", sourceObjectRevision: "r1" } });

class FakeWorker implements TopologySnapshotWorker {
  request: any;
  terminated = false;
  listeners = new Map<string, Set<(event: any) => void>>();
  postMessage(value: unknown) { this.request = value; }
  addEventListener(type: string, listener: (event: any) => void) { const set = this.listeners.get(type) ?? new Set(); set.add(listener); this.listeners.set(type, set); }
  removeEventListener(type: string, listener: (event: any) => void) { this.listeners.get(type)?.delete(listener); }
  terminate() { this.terminated = true; }
  emit(type: string, value: any) { for (const listener of [...this.listeners.get(type) ?? []]) listener(value); }
  complete() { this.emit("message", { data: { type: "result", jobId: this.request.jobId, source: this.request.source, output: executeTopologySnapshotPayload(this.request.payload) } }); }
}
const setup = (createWorker?: () => FakeWorker) => {
  const value = input(), worker = new FakeWorker(), prepared = prepareTopologySnapshotPayload(value);
  if (!("payload" in prepared)) throw new Error("Expected eligible request");
  let current: ScientificSourceGeneration | null = topologySnapshotSource(value);
  const service = createInProcessScientificJobService({ adapters: [createTopologySnapshotJobAdapter(createWorker ?? (() => worker))], resolveSource: () => current });
  const request = createTopologySnapshotJobRequest("snapshot-test", current, prepared.payload);
  return { worker, service, request, setCurrent: (source: ScientificSourceGeneration | null) => { current = source; } };
};
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("Topology snapshot worker operation", () => {
  it("preserves exact Mesh mathematics, source mapping and fidelity without transferring positions", () => {
    const value = input();
    if (value.kind !== "Mesh") throw new Error("Mesh input");
    const prepared = prepareTopologySnapshotPayload(value);
    if (!("payload" in prepared)) throw new Error("Expected payload");
    expect(prepared.payload).not.toHaveProperty("positions");
    const result = executeTopologySnapshotPayload(prepared.payload);
    expect(result.result).toEqual(analyzeRevisionedMeshTopologyHandoff(createRevisionedMeshTopologyHandoff(value.input)));
    expect(result.result.analysis?.homology.value?.integer.groups.map((group) => group.notation)).toEqual(["Z", "0", "Z"]);
    expect(result.meshHandoff?.locateBack.triangles.f0?.sourceMeshRevision).toBe("r1");
  });
  it("preserves Geometry conversion qualification and captured handoffs", () => {
    const geometry = { mesh: mesh(), sourceObjectId: "geometry:tetra", sourceObjectRevision: "r2", conversionMethod: "display tessellation", fidelity: "tessellated-approximation" as const, correspondence: "partial" as const };
    const prepared = prepareTopologySnapshotPayload({ kind: "Geometry", input: geometry });
    if (!("payload" in prepared)) throw new Error("Expected payload");
    expect(executeTopologySnapshotPayload(prepared.payload).result).toEqual(analyzeGeometryTopologySnapshot(geometry));
    const handoff = createRevisionedMeshTopologyHandoff({ mesh: mesh(), sourceObjectId: "mesh", sourceObjectRevision: "r3" });
    expect(executeTopologySnapshotPayload({ kind: "Captured", handoff }).meshHandoff).toEqual(handoff);
  });
  it("refuses oversized sources before reading positions or copying indices", () => {
    const value = input();
    if (value.kind !== "Mesh") throw new Error("Mesh input");
    Object.defineProperty(value.input.mesh, "positions", { value: { length: 10_000_000, [Symbol.iterator]: () => { throw new Error("read positions"); } } });
    const indices = new Uint32Array([0, 1, 2]);
    Object.defineProperty(indices, Symbol.iterator, { value: () => { throw new Error("copied indices"); } });
    value.input.mesh.indices = indices;
    const result = prepareTopologySnapshotPayload(value);
    expect(result).not.toHaveProperty("payload");
    if ("result" in result) expect(result.result.diagnostics[0]?.code).toBe("adapter/exact-analysis-budget");
  });
  it("rejects malformed or oversized worker inputs", () => {
    for (const value of [null, {}, { kind: "Mesh", vertexCount: 100_000 }, { kind: "Geometry", vertexCount: 1, indices: [], label: "x", sourceObjectId: "g", sourceObjectRevision: "1" }]) {
      expect(() => executeTopologySnapshotPayload(value)).toThrow();
    }
  });
  it.each([undefined, false, true])("keeps Geometry trim qualification %s canonical across the job boundary", (unresolvedTrims) => {
    const geometry = { mesh: mesh(), sourceObjectId: "geometry:tetra", sourceObjectRevision: "r2", conversionMethod: "display tessellation",
      fidelity: "tessellated-approximation" as const, correspondence: "partial" as const, unresolvedTrims };
    const prepared = prepareTopologySnapshotPayload({ kind: "Geometry", input: geometry });
    if (!("payload" in prepared)) throw new Error("Expected payload");
    const output = executeTopologySnapshotPayload(prepared.payload);
    expect(output.result).toEqual(analyzeGeometryTopologySnapshot(geometry));
    expect(() => canonicalJsonByteLength(output as unknown as CanonicalJsonValue)).not.toThrow();
  });
});

describe("Topology worker uses the shared scientific job lifecycle", () => {
  it("publishes only after the worker completes and terminates the worker", async () => {
    const { worker, service, request } = setup();
    const pending = service.submit(request);
    await Promise.resolve(); await Promise.resolve();
    expect(worker.request.jobId).toBe(request.jobId);
    expect(worker.terminated).toBe(false);
    worker.complete();
    expect(await pending).toMatchObject({ ok: true, output: { result: { status: "accepted", readOnly: true } } });
    expect(worker.terminated).toBe(true);
    expect([...worker.listeners.values()].every((set) => set.size === 0)).toBe(true);
  });
  it.each(["cancel", "stale", "timeout"])("terminates active CPU work after %s and ignores late output", async (action) => {
    vi.useFakeTimers();
    const { worker, service, request, setCurrent } = setup();
    const events: string[] = []; service.subscribe((event) => events.push(event.type));
    const pending = service.submit(request);
    await Promise.resolve(); await Promise.resolve();
    if (action === "cancel") service.cancel(request.jobId);
    if (action === "stale") setCurrent({ ...request.source, revision: 2 });
    await vi.advanceTimersByTimeAsync(action === "timeout" ? 20_025 : 25);
    expect(await pending).toMatchObject({ ok: false, code: action === "cancel" ? "cancelled" : action === "stale" ? "stale-source" : "deadline-exceeded" });
    expect(worker.terminated).toBe(true);
    worker.complete();
    expect(events).not.toContain("scientific-job.completed");
    expect(vi.getTimerCount()).toBe(0);
  });
  it.each(["error", "messageerror", "malformed", "crossed"])("cleans up after %s responses", async (kind) => {
    const { worker, service, request } = setup();
    const pending = service.submit(request); await Promise.resolve(); await Promise.resolve();
    if (kind === "error" || kind === "messageerror") worker.emit(kind, { message: "Worker broke" });
    else worker.emit("message", { data: { type: "result", jobId: kind === "crossed" ? "other" : request.jobId, source: request.source, output: {} } });
    expect(await pending).toMatchObject({ ok: false, code: "adapter-failed" });
    expect(worker.terminated).toBe(true);
  });
  it("reports worker startup failure without falling back to blocking computation", async () => {
    const { service, request } = setup(() => { throw new Error("Worker unavailable"); });
    expect(await service.submit(request)).toMatchObject({ ok: false, code: "adapter-failed", message: expect.stringContaining("Worker unavailable") });
  });
  it.each(["maxInputBytes", "maxMemoryBytes", "maxWorkUnits"] as const)("enforces %s before worker startup", async (limit) => {
    const createWorker = vi.fn(() => new FakeWorker());
    const { service, request } = setup(createWorker);
    expect(await service.submit({ ...request, limits: { ...request.limits, [limit]: 1 } })).toMatchObject({ ok: false });
    expect(createWorker).not.toHaveBeenCalled();
  });
  it("enforces output size after worker completion without retaining the worker", async () => {
    const { worker, service, request } = setup();
    const pending = service.submit({ ...request, limits: { ...request.limits, maxOutputBytes: 1 } });
    await Promise.resolve(); await Promise.resolve(); worker.complete();
    expect(await pending).toMatchObject({ ok: false, code: "output-limit-exceeded" });
    expect(worker.terminated).toBe(true);
  });
});
