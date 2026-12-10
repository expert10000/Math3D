import { describe, expect, it, vi } from "vitest";
import { meshAppCallback as callback } from "../../../tests/helpers/meshAppCallbacks";
import { captureMeshOperationSourceGuard } from "./meshOperationSourceGuard";
import { captureMeshBooleanOperandGuard, type MeshBooleanSceneSnapshot } from "./meshBooleanOperandGuard";

function harness(operation = "union", deferredDigest = 0) {
  const mesh = { label: "A", source: { kind: "proceduralObjects" },
    positions: Float32Array.from([0,0,0,1,0,0,0,1,0]), indices: Uint32Array.from([0,1,2]) };
  const b = { id: "b", name: "B" }, copy = { id: "copy", name: "A copy", mesh,
    transform: { position: { x: .35, y: 0, z: 0 } } };
  const scene = { current: { objects: [], datasets: [b], selectedId: "b", generation: 1 } as MeshBooleanSceneSnapshot };
  const source = { current: { sourceGeneration: () => ({ documentId: "a", revision: 1, structuralHash: "a", generation: 1 }) } };
  const revisions = { current: { b: 1 } as Record<string, number> };
  const error = vi.fn(), status = vi.fn(), busy = vi.fn(), apply = vi.fn(), publish = vi.fn(), review = vi.fn(), evidence = vi.fn();
  const validation = vi.fn(), duplicate = vi.fn(() => copy);
  const stages: Array<{ finish: (value: unknown) => void; fail: (error: Error) => void }> = [];
  const digests: Array<() => void> = []; let digestCount = 0;
  const worker = vi.fn(() => new Promise((finish, fail) => stages.push({ finish, fail })));
  const captureSource = (label: string) => callback("captureMeshOperationSource", {
    captureMeshOperationSourceGuard, meshDocumentAdapterRef: source, meshDatasetPublishTraceCounterRef: { current: 1 },
    setMeshOperationError: error,
  })(label);
  const captureBoolean = (...args: unknown[]) => callback("captureMeshBooleanSources", {
    captureMeshOperationSource: captureSource, captureMeshBooleanOperandGuard, meshBooleanSceneRef: scene,
    geometryObjectRevisionByIdRef: revisions, setMeshOperationError: error, setMeshOperationBooleanStatus: status,
  })(...args);
  const context = {
    meshOperationBusy: false, cgalHealthState: { ok: true }, getMeshForMeshOperation: () => mesh,
    buildActiveMeshLabel: () => "A", meshOperationLastValidation: null, meshOperationAnalysisKey: () => "key",
    getBooleanValidationBlockers: () => [], meshOperationBooleanStrategy: "fast", meshOperationBooleanOperation: operation,
    meshOperationBooleanOperandObjectId: "b", resolveGeometrySceneMeshById: () => ({ object: b, mesh }),
    meshBooleanCancelRequestedRef: { current: false }, setMeshBooleanEvidence: evidence,
    setMeshOperationBusy: busy, setMeshOperationError: error, setMeshOperationBooleanStatus: status,
    meshOperationOutputMode: "derived", meshOperationOutputModeForRequest: "new-object", meshOperationBooleanCurveRadius: 0,
    captureMeshBooleanSources: captureBoolean, runMeshOperation: worker, surfaceMeshData: mesh,
    summarizeMeshOperationResult: (result: { status: string }) => ({ status: result.status, validation: {}, timestamp: 1 }),
    publishMeshOperationResult: publish, setMeshOperationLastValidation: validation,
    applyMeshOperationResultToSurfaceMesh: apply, startMeshBooleanReview: review,
    measureBooleanResult: () => ({ volume: 1 }), cloneSurfaceMeshData: (value: unknown) => value,
    handleDuplicateActiveMeshForBoolean: duplicate,
    applySurfaceMeshOps: (value: unknown) => value, mergeMeshData: () => mesh,
    MESH_OPERATION_LABELS: { "boolean-split": "Boolean split" },
    crypto: { subtle: { digest: () => ++digestCount === deferredDigest
      ? new Promise<ArrayBuffer>(resolve => digests.push(() => resolve(new ArrayBuffer(32))))
      : Promise.resolve(new ArrayBuffer(32)) } },
  };
  const result = (resultStatus = "success") => ({ status: resultStatus, resultMesh: resultStatus === "error" ? null : mesh,
    before: { faceCount: 1 }, after: { faceCount: 1 }, warnings: [], errors: [{ message: "Worker failed" }], durationMs: 1 });
  const changeSource = () => { source.current = { sourceGeneration: () => ({ documentId: "other", revision: 1, structuralHash: "other", generation: 1 }) }; };
  const changeB = () => { scene.current = { ...scene.current, datasets: scene.current.datasets.map(object =>
    object.id === scene.current.selectedId ? { ...object } : object), generation: scene.current.generation + 1 }; };
  return { run: () => callback("handleMeshOperationBoolean", context)(), auto: () => callback("handleAutoUnionWithOffsetCopy", context)(),
    result, stages, worker, digests, source, scene, revisions, context, changeSource, changeB,
    error, status, busy, apply, publish, review, evidence, validation, duplicate, copy };
}

const waitForStage = (f: ReturnType<typeof harness>, count: number) =>
  vi.waitFor(() => expect(f.worker).toHaveBeenCalledTimes(count), { interval: 1 });
const expectDiscarded = (f: ReturnType<typeof harness>) => {
  expect(f.apply).not.toHaveBeenCalled();
  expect(f.review).not.toHaveBeenCalled();
  expect(f.evidence.mock.calls.filter(([value]) => value !== null)).toHaveLength(0);
  expect(f.busy.mock.calls.at(-1)).toEqual([false]);
  expect(f.context.meshBooleanCancelRequestedRef.current).toBe(false);
};
const cancel = (f: ReturnType<typeof harness>) => { f.context.meshBooleanCancelRequestedRef.current = true; };
const publishCopy = (f: ReturnType<typeof harness>) => {
  f.scene.current = { ...f.scene.current, datasets: [f.copy], selectedId: f.copy.id, generation: 2 };
  f.revisions.current.copy = 1;
};

describe("Mesh Boolean publication lifecycle", () => {
  it.each(["source", "operand", "remove", "reselect", "revision"])("discards a completed Boolean after changing %s", async change => {
    const f = harness(); const pending = f.run(); await waitForStage(f, 1);
    if (change === "source") f.changeSource();
    if (change === "operand") f.changeB();
    if (change === "remove") f.scene.current = { ...f.scene.current, datasets: [], generation: 2 };
    if (change === "reselect") f.scene.current = { ...f.scene.current, selectedId: "other" };
    if (change === "revision") f.revisions.current.b++;
    f.stages[0].finish(f.result()); await pending;
    expectDiscarded(f); expect(f.publish).not.toHaveBeenCalled();
    expect(f.error.mock.calls.at(-1)?.[0]).toMatch(/changed/i);
  });

  it.each(["union", "difference", "intersection", "imprint"])("applies an unchanged %s exactly once", async operation => {
    const f = harness(operation); const pending = f.run(); await waitForStage(f, 1);
    f.stages[0].finish(f.result()); await pending;
    expect(f.apply).toHaveBeenCalledTimes(1); expect(f.review).toHaveBeenCalledTimes(1);
    expect(f.status.mock.calls.at(-1)?.[0]).toMatch(/completed/);
    expect(f.busy.mock.calls.at(-1)).toEqual([false]);
  });

  it.each([1, 2, 3])("checks authority after fingerprint %s", async digest => {
    const f = harness("union", digest); const pending = f.run();
    if (digest === 3) { await waitForStage(f, 1); f.stages[0].finish(f.result()); }
    await vi.waitFor(() => expect(f.digests).toHaveLength(1), { interval: 1 });
    f.changeB(); f.digests[0](); await pending;
    expectDiscarded(f); expect(f.worker).toHaveBeenCalledTimes(digest === 3 ? 1 : 0);
  });

  it.each([1, 2, 3])("honors cancellation after fingerprint %s", async digest => {
    const f = harness("union", digest); const pending = f.run();
    if (digest === 3) { await waitForStage(f, 1); f.stages[0].finish(f.result()); }
    await vi.waitFor(() => expect(f.digests).toHaveLength(1), { interval: 1 });
    cancel(f); f.digests[0](); await pending;
    expectDiscarded(f); expect(f.status.mock.calls.at(-1)).toEqual(["Boolean cancelled."]);
  });

  it.each(["error-result", "exception", "cancel"])("discards late worker %s without publishing history", async outcome => {
    const f = harness(); const pending = f.run(); await waitForStage(f, 1);
    if (outcome === "cancel") cancel(f); else f.changeSource();
    if (outcome === "exception") f.stages[0].fail(new Error("stale worker failure"));
    else f.stages[0].finish(f.result("error"));
    await pending; expectDiscarded(f); expect(f.publish).not.toHaveBeenCalled();
    expect(f.error.mock.calls.flat()).not.toContain("stale worker failure");
  });

  it.each([1, 2, 3])("stops split after its %s worker stage changes inputs", async stage => {
    const f = harness("split"); const pending = f.run();
    for (let i = 0; i < stage; i++) {
      await waitForStage(f, i + 1);
      if (i === stage - 1) f.changeB();
      f.stages[i].finish(f.result());
    }
    await pending; expectDiscarded(f); expect(f.worker).toHaveBeenCalledTimes(stage);
  });

  it("applies an unchanged split after all three stages", async () => {
    const f = harness("split"); const pending = f.run();
    for (let i = 0; i < 3; i++) { await waitForStage(f, i + 1); f.stages[i].finish(f.result()); }
    await pending; expect(f.apply).toHaveBeenCalledTimes(1); expect(f.review).toHaveBeenCalledTimes(1);
    expect(f.status.mock.calls.at(-1)).toEqual(["Split completed."]);
  });

  it.each(["error-result", "exception"])("retains current worker %s reporting", async outcome => {
    const f = harness(); const pending = f.run(); await waitForStage(f, 1);
    if (outcome === "exception") f.stages[0].fail(new Error("current worker failure"));
    else f.stages[0].finish(f.result("error"));
    await pending; expectDiscarded(f); expect(f.status.mock.calls.at(-1)).toEqual(["union failed."]);
    expect(f.publish).toHaveBeenCalledTimes(outcome === "exception" ? 0 : 1);
    expect(f.error.mock.calls.at(-1)?.[0]).toMatch(/failed|failure/i);
  });
});

describe("Mesh Auto Union publication lifecycle", () => {
  it.each(["source", "cancel", "exception"])("stops after validation on %s", async change => {
    const f = harness(); const pending = f.auto(); await waitForStage(f, 1);
    if (change === "cancel") cancel(f); else f.changeSource();
    if (change === "exception") f.stages[0].fail(new Error("stale worker failure"));
    else f.stages[0].finish(f.result());
    await pending; expectDiscarded(f); expect(f.publish).not.toHaveBeenCalled();
    expect(f.validation).not.toHaveBeenCalled(); expect(f.duplicate).not.toHaveBeenCalled();
    expect(f.worker).toHaveBeenCalledTimes(1);
  });

  it.each(["source", "operand", "remove", "reselect", "cancel", "exception"])("discards union completion after %s", async change => {
    const f = harness(); const pending = f.auto(); await waitForStage(f, 1);
    f.stages[0].finish(f.result()); await waitForStage(f, 2); publishCopy(f);
    if (change === "source" || change === "exception") f.changeSource();
    if (change === "operand") f.changeB();
    if (change === "remove") f.scene.current = { ...f.scene.current, datasets: [], generation: 3 };
    if (change === "reselect") f.scene.current = { ...f.scene.current, selectedId: "other" };
    if (change === "cancel") cancel(f);
    if (change === "exception") f.stages[1].fail(new Error("stale worker failure"));
    else f.stages[1].finish(f.result());
    await pending; expectDiscarded(f); expect(f.publish).toHaveBeenCalledTimes(1);
    expect(f.error.mock.calls.flat()).not.toContain("stale worker failure");
  });

  it.each(["pending", "published"])("accepts its own %s offset copy", async mode => {
    const f = harness(); f.context.meshBooleanCancelRequestedRef.current = true;
    const pending = f.auto(); await waitForStage(f, 1);
    f.stages[0].finish(f.result()); await waitForStage(f, 2);
    if (mode === "published") publishCopy(f);
    f.stages[1].finish(f.result()); await pending;
    expect(f.evidence).toHaveBeenCalledWith(null); expect(f.apply).toHaveBeenCalledTimes(1);
    expect(f.review).toHaveBeenCalledTimes(1); expect(f.validation).toHaveBeenCalledTimes(1);
    expect(f.apply.mock.calls[0][2]).toMatchObject({ forceDerived: true });
    expect(f.status.mock.calls.at(-1)?.[0]).toMatch(/Auto Union completed/);
    expect(f.busy.mock.calls.at(-1)).toEqual([false]);
  });
});
