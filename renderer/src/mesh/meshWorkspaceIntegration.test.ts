import { meshAppCallback as callback } from "../../../tests/helpers/meshAppCallbacks";
import { describe, expect, it, vi } from "vitest";
import { MESH_SMOOTH_FULL_SOURCE_REASON } from "../components/MeshOperationsPanel";
import { retainedFullMeshForFastPreview } from "./fastPreviewProxy";
import { selectMeshExportSource } from "./meshExport";
import { captureMeshOperationSourceGuard } from "./meshOperationSourceGuard";
import type { SurfaceMeshData } from "./surfaceMesh";

const preview: SurfaceMeshData = { label: "Preview", source: { kind: "proceduralObjects" }, positions: new Float32Array(9) };
const full: SurfaceMeshData = { ...preview, label: "Full", positions: new Float32Array(90) };

const singleStageOperations = ["Repair", "RepairValidate", "Remesh", "CleanNormals", "Decimate", "Smooth", "Validate"];
function operationHarness(operation: string, fastPreview = false, outputMode = "replace") {
  const sourceA = { documentId: "mesh:a", revision: 1, structuralHash: "sha256:a", generation: 1 };
  const sourceRef: { current: { sourceGeneration: () => typeof sourceA } | null } = { current: { sourceGeneration: () => sourceA } };
  const publicationRef = { current: 1 };
  const apply = vi.fn(() => {
    sourceRef.current = { sourceGeneration: () => ({ ...sourceA, revision: 2, generation: 2 }) };
    publicationRef.current++;
  });
  const publish = vi.fn(), validation = vi.fn(), error = vi.fn(), busy = vi.fn();
  const stages: Array<{ finish: (value: unknown) => void; fail: (error: Error) => void }> = [];
  const capture = (label: string) => callback("captureMeshOperationSource", {
    captureMeshOperationSourceGuard, meshDocumentAdapterRef: sourceRef,
    meshDatasetPublishTraceCounterRef: publicationRef, setMeshOperationError: error,
  })(label);
  const mesh = { ...full, indices: Uint32Array.from([0, 1, 2]) };
  const retained = { previewMesh: preview, fullMesh: mesh };
  const largeSurfaceMeshResolutionCacheRef = { current: fastPreview ? retained : null };
  const getMeshForMeshOperation = vi.fn(() => mesh);
  const getMeshForSmoothOperation = callback("getMeshForSmoothOperation", {
    surfaceMeshData: fastPreview ? preview : mesh, retainedFullMeshForFastPreview,
    largeSurfaceMeshResolutionCacheRef, MESH_SMOOTH_FULL_SOURCE_REASON,
    getMeshForMeshOperation, setMeshOperationError: error,
  });
  const worker = vi.fn(() => new Promise((finish, fail) => { stages.push({ finish, fail }); }));
  const run = callback(`handleMeshOperation${operation}`, {
    meshOperationBusy: false, cgalHealthState: { ok: true },
    getMeshForMeshOperation, getMeshForSmoothOperation, buildActiveMeshLabel: () => "Mesh",
    meshDocumentAdapterRef: sourceRef, captureMeshOperationSource: capture,
    setMeshOperationBusy: busy, setMeshOperationError: error,
    meshOperationOutputModeForRequest: outputMode, meshOperationAnalysisKey: () => "mesh-key",
    runMeshOperation: worker,
    summarizeMeshOperationResult: (result: { status: string }) => ({ validation: {}, status: result.status, timestamp: 1 }),
    applyMeshOperationResultToSurfaceMesh: apply, publishMeshOperationResult: publish,
    setMeshOperationLastValidation: validation, setSurfaceMeshTopologyStatus: vi.fn(),
  });
  const result = (status = "success") => ({ status, resultMesh: status === "success" ? mesh : null,
    before: { faceCount: 1 }, after: { faceCount: 1 }, warnings: [], errors: [{ message: "Worker failed" }] });
  const switchSource = () => { sourceRef.current = { sourceGeneration: () => ({ ...sourceA, documentId: "mesh:b" }) }; };
  return { run, stages, result, switchSource, sourceRef, publicationRef, apply, publish, validation, error, busy, worker,
    retained, largeSurfaceMeshResolutionCacheRef, sourceA, getMeshForMeshOperation };
}

function latestResultHarness(operation: "Validate" | "Repair") {
  const mesh = { ...full, indices: Uint32Array.from([0, 1, 2]) };
  const latest: { current: typeof mesh | null } = { current: mesh };
  const source = { current: { sourceGeneration: () => ({ documentId: "mesh:a", revision: 1, structuralHash: "a", generation: 1 }) } };
  const error = vi.fn(), status = vi.fn(), busy = vi.fn(), publish = vi.fn(), validation = vi.fn(), objects = vi.fn();
  let finish!: (value: unknown) => void, fail!: (error: Error) => void;
  const captureSource = (label: string) => callback("captureMeshOperationSource", {
    captureMeshOperationSourceGuard, meshDocumentAdapterRef: source,
    meshDatasetPublishTraceCounterRef: { current: 1 }, setMeshOperationError: error,
  })(label);
  const captureResult = (label: string) => callback("captureMeshOperationResult", {
    captureMeshOperationSource: captureSource, meshOperationLastResultMeshRef: latest,
    setMeshOperationError: error, setGeometryBooleanPreviewStatus: status,
  })(label);
  const run = callback(`handle${operation}LastMeshOperationResult`, {
    meshOperationBusy: false, cgalHealthState: { ok: true }, meshOperationLastResultMeshRef: latest,
    captureMeshOperationResult: captureResult, setMeshOperationBusy: busy, setMeshOperationError: error,
    setGeometryBooleanPreviewStatus: status, setSurfaceMeshTopologyStatus: vi.fn(),
    runMeshOperation: () => new Promise((resolve, reject) => { finish = resolve; fail = reject; }),
    summarizeMeshOperationResult: (result: { status: string }) => ({ status: result.status,
      validation: result.status === "error" ? null : {}, repairValidation: { after: {} }, timestamp: 1, beforeFaces: 1, afterFaces: 1 }),
    publishMeshOperationResult: publish, setMeshOperationLastValidation: validation,
    meshOperationAnalysisKey: () => "mesh-key", makeId: () => "repaired-object",
    applySurfaceMeshOps: (value: unknown) => value, cloneSurfaceMeshData: (value: object, label: string) => ({ ...value, label }),
    toDetachedMeshData: (value: unknown) => value, setGeometryDatasetMeshObjects: objects,
    setGeometrySelectedObjectId: vi.fn(), setGeometryBooleanComposerReview: vi.fn(),
  });
  return { mesh, latest, source, error, status, busy, publish, validation, objects, run,
    finish: (resultStatus = "success") => finish({ status: resultStatus, resultMesh: mesh, warnings: [], errors: [{ message: "Worker failed" }] }),
    fail: () => fail(new Error("Worker failed")) };
}

describe("Mesh latest-result publication", () => {
  it.each(["Validate", "Repair"] as const)("discards %s when its captured result is replaced, cleared, or its source changes", async operation => {
    for (const change of ["replace", "clear", "source"]) {
      const f = latestResultHarness(operation);
      const pending = f.run();
      if (change === "replace") f.latest.current = { ...f.mesh, positions: f.mesh.positions.slice() };
      if (change === "clear") f.latest.current = null;
      if (change === "source") f.source.current = { sourceGeneration: () => ({ documentId: "mesh:b", revision: 1, structuralHash: "b", generation: 1 }) };
      const expected = f.latest.current;
      f.finish();
      await pending;
      expect(f.publish).not.toHaveBeenCalled();
      expect(f.validation).not.toHaveBeenCalled();
      expect(f.objects).not.toHaveBeenCalled();
      expect(f.latest.current).toBe(expected);
      expect(f.error.mock.calls.at(-1)?.[0]).toMatch(/changed/i);
      expect(f.busy.mock.calls.at(-1)).toEqual([false]);
    }
  });
  it.each(["Validate", "Repair"] as const)("discards late %s failures for another latest result", async operation => {
    const f = latestResultHarness(operation);
    const pending = f.run();
    f.latest.current = { ...f.mesh };
    f.fail();
    await pending;
    expect(f.publish).not.toHaveBeenCalled();
    expect(f.error.mock.calls.at(-1)?.[0]).toMatch(/changed/i);
    expect(f.busy.mock.calls.at(-1)).toEqual([false]);
  });
  it.each(["Validate", "Repair"] as const)("retains %s results on their unchanged source", async operation => {
    const f = latestResultHarness(operation);
    const pending = f.run(); f.finish(); const recorded = await pending;
    expect(f.publish).toHaveBeenCalledTimes(1);
    expect(f.validation).toHaveBeenCalledTimes(1);
    expect(f.objects).toHaveBeenCalledTimes(operation === "Repair" ? 1 : 0);
    if (operation === "Validate") expect(recorded).toBe(true);
    expect(f.busy.mock.calls.at(-1)).toEqual([false]);
  });
  it.each([true, false])("only announces recorded Geometry validation when the validator returns %s", async recorded => {
    const status = vi.fn();
    await callback("handleValidateGeometryBooleanResult", { geometryBooleanComposerReview: { resultId: "result-a" },
      setGeometryBooleanPreviewStatus: status, handleValidateLastMeshOperationResult: async () => recorded })();
    expect(status.mock.calls.at(-1)?.[0]).toMatch(recorded ? /^Boolean result validation recorded/ : /not recorded/i);
  });
  it.each(["error", "throw"])("does not report a current failed validation as recorded: %s", async outcome => {
    const f = latestResultHarness("Validate");
    const pending = f.run();
    if (outcome === "throw") f.fail(); else f.finish("error");
    expect(await pending).toBe(false);
    expect(f.validation).not.toHaveBeenCalled();
    expect(f.error.mock.calls.at(-1)).toEqual(["Worker failed"]);
    expect(f.busy.mock.calls.at(-1)).toEqual([false]);
  });
});

describe("Mesh workspace callback integration", () => {
  it.each([
    ["Smooth", "replace"], ["Smooth", "new-object"],
    ["SmoothValidateCurrentMesh", "replace"], ["SmoothValidateCurrentMesh", "new-object"],
  ])("rejects %s in %s mode before dispatch from a fast preview", async (operation, mode) => {
    const f = operationHarness(operation, true, mode);
    await f.run();

    expect(f.error).toHaveBeenLastCalledWith(MESH_SMOOTH_FULL_SOURCE_REASON);
    expect(f.getMeshForMeshOperation).not.toHaveBeenCalled();
    expect(f.worker).not.toHaveBeenCalled();
    expect(f.apply).not.toHaveBeenCalled();
    expect(f.publish).not.toHaveBeenCalled();
    expect(f.sourceRef.current?.sourceGeneration()).toBe(f.sourceA);
    expect(f.largeSurfaceMeshResolutionCacheRef.current).toBe(f.retained);
  });

  it("validates the full buffers from a fast preview without editing or dropping them", async () => {
    const f = operationHarness("Validate", true);
    const pending = f.run();
    expect(f.worker).toHaveBeenCalledWith(expect.objectContaining({ operation: "cgal-validate" }),
      { primaryMesh: f.retained.fullMesh });
    f.stages[0].finish(f.result());
    await pending;

    expect(f.apply).not.toHaveBeenCalled();
    expect(f.publish).toHaveBeenCalledOnce();
    expect(f.largeSurfaceMeshResolutionCacheRef.current).toBe(f.retained);
    expect(f.sourceRef.current?.sourceGeneration()).toBe(f.sourceA);
  });

  it.each([
    ["handleWeldSurfaceMesh", "welding"],
    ["handleTriangulateSurfaceMesh", "editing"],
    ["handleRecomputeSurfaceMeshNormals", "editing"],
    ["handleSubdivideSurfaceMeshOp", "editing"],
    ["handleCenterSurfaceMesh", "editing"],
    ["handleNormalizeSurfaceMeshScale", "editing"],
  ])("blocks %s on the fast preview even when called outside the disabled control", (handler, action) => {
    const retained = { previewMesh: preview, fullMesh: full };
    const largeSurfaceMeshResolutionCacheRef = { current: retained };
    const compute = vi.fn();
    const publish = vi.fn();
    const error = vi.fn();
    const getSurfaceMeshForEdit = callback("getSurfaceMeshForEdit", {
      surfaceMeshData: preview,
      retainedFullMeshForFastPreview,
      largeSurfaceMeshResolutionCacheRef,
    });

    callback(handler, {
      getSurfaceMeshForEdit,
      surfaceMeshWeldBusy: false,
      weldSurfaceMeshVertices: compute,
      computeVertexNormals: compute,
      subdivideSurfaceMesh: compute,
      applySurfaceMeshOps: compute,
      setMeshDataset: publish,
      setSurfaceMeshWeldError: error,
      setSurfaceMeshOpsError: error,
    })();

    expect(error).toHaveBeenLastCalledWith(`Open the full mesh source before ${action}.`);
    expect(compute).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(largeSurfaceMeshResolutionCacheRef.current).toBe(retained);
  });

  it("does not add a Normals result if the mesh edit was blocked", () => {
    const addUnifiedDerivedNode = vi.fn();
    callback("runUnifiedPipelineAction", {
      unifiedSelectedNode: null,
      unifiedObjectModel: {},
      unifiedCanNormals: true,
      unifiedMeshReady: true,
      handleRecomputeSurfaceMeshNormals: () => false,
      addUnifiedDerivedNode,
    })("normals");
    expect(addUnifiedDerivedNode).not.toHaveBeenCalled();
  });

  it.each([...singleStageOperations, "SmoothValidateCurrentMesh"])("discards late %s results after switching Mesh source", async operation => {
    const f = operationHarness(operation);
    const pending = f.run();
    f.switchSource();
    f.stages[0].finish(f.result());
    await pending;
    expect(f.apply).not.toHaveBeenCalled();
    expect(f.publish).not.toHaveBeenCalled();
    expect(f.validation).not.toHaveBeenCalled();
    expect(f.error.mock.calls.at(-1)?.[0]).toMatch(/source changed/i);
    expect(f.busy.mock.calls.at(-1)).toEqual([false]);
    expect(f.worker).toHaveBeenCalledTimes(1);
  });
  it.each(singleStageOperations)("allows %s to finish on its unchanged source", async operation => {
    const f = operationHarness(operation);
    const pending = f.run();
    f.stages[0].finish(f.result());
    await pending;
    expect(f.apply).toHaveBeenCalledTimes(operation === "Validate" ? 0 : 1);
    expect(f.publish).toHaveBeenCalledTimes(operation === "Validate" ? 1 : 0);
    expect(f.error.mock.calls).toEqual([[null]]);
    expect(f.busy.mock.calls.at(-1)).toEqual([false]);
  });
  it.each(singleStageOperations)("discards a rejected %s request from a former source", async operation => {
    const f = operationHarness(operation);
    const pending = f.run();
    f.switchSource();
    f.stages[0].fail(new Error("Worker failed"));
    await pending;
    expect(f.apply).not.toHaveBeenCalled();
    expect(f.publish).not.toHaveBeenCalled();
    expect(f.error.mock.calls.at(-1)?.[0]).toMatch(/source changed/i);
    expect(f.busy.mock.calls.at(-1)).toEqual([false]);
  });
  it.each(singleStageOperations)("retains genuine %s errors for the current source", async operation => {
    const f = operationHarness(operation);
    const pending = f.run();
    f.stages[0].finish(f.result("error"));
    await pending;
    expect(f.apply).not.toHaveBeenCalled();
    expect(f.publish).toHaveBeenCalledTimes(1);
    expect(f.error.mock.calls.at(-1)).toEqual(["Worker failed"]);
    expect(f.busy.mock.calls.at(-1)).toEqual([false]);
  });
  it("discards a late operation on a replaced sampled mesh without native identity", async () => {
    const f = operationHarness("Remesh");
    f.sourceRef.current = null;
    const pending = f.run();
    f.publicationRef.current++;
    f.stages[0].finish(f.result());
    await pending;
    expect(f.apply).not.toHaveBeenCalled();
    expect(f.error.mock.calls.at(-1)?.[0]).toMatch(/source changed/i);
  });
  it.each(["unchanged", "switch", "reject after switch"])("handles Smooth + validate's second stage: %s", async outcome => {
    const f = operationHarness("SmoothValidateCurrentMesh");
    const pending = f.run();
    f.stages[0].finish(f.result());
    await vi.waitFor(() => expect(f.worker).toHaveBeenCalledTimes(2), { timeout: 1000, interval: 1 });
    expect(f.apply).toHaveBeenCalledTimes(1);
    if (outcome !== "unchanged") f.switchSource();
    if (outcome === "reject after switch") f.stages[1].fail(new Error("Old validation failed"));
    else f.stages[1].finish(f.result());
    await pending;
    expect(f.publish).toHaveBeenCalledTimes(outcome === "unchanged" ? 1 : 0);
    expect(f.validation).toHaveBeenCalledTimes(outcome === "unchanged" ? 1 : 0);
    if (outcome === "unchanged") expect(f.error.mock.calls).toEqual([[null]]);
    else expect(f.error.mock.calls.at(-1)?.[0]).toMatch(/source changed/i);
    expect(f.busy.mock.calls.at(-1)).toEqual([false]);
  });
  it.each(["Obj", "Ply", "Glb"])("exports selected source through the %s callback", async format => {
    const method = { Obj: "OBJ", Ply: "PLY", Glb: "GLB" }[format]!;
    for (const resolution of ["full", "preview"] as const) {
      const exporter = vi.fn();
      const run = callback(`handleExportSurfaceMesh${format}`, {
        surfaceMeshExportBusy: false, surfaceMeshData: preview, meshExportResolution: resolution,
        largeSurfaceMeshResolutionCacheRef: { current: { fullMesh: full, previewMesh: preview } },
        selectMeshExportSource, sanitizeFileBase: (value: string) => value,
        setSurfaceMeshExportBusy: vi.fn(), setSurfaceMeshExportError: vi.fn(),
        [`exportMeshTo${method}`]: exporter,
      });
      await run();
      expect(exporter.mock.calls[0][0]).toBe(resolution === "full" ? full : preview);
    }
  });
  it("keeps the active mesh and full-source cache when a large import is rejected", async () => {
    const reset = vi.fn(), publish = vi.fn(), prepare = vi.fn(), busy = vi.fn();
    const run = callback("handleLoadSurfaceMeshFile", {
      LARGE_MESH_FAST_LOAD_FILE_BYTES: 5 * 1024 * 1024, surfaceMeshMergeVertices: true,
      resetLargeSurfaceMeshFullPreviewForNewLoad: reset, setMeshDataset: publish,
      prepareLargeSurfaceMeshInteractiveLoad: prepare, setSurfaceMeshImportBusy: busy,
      setSurfaceMeshImportError: vi.fn(), loadSurfaceMeshFromFile: vi.fn().mockRejectedValue(new Error("Invalid coordinates")),
    });
    await run([{ name: "invalid.obj", size: 6 * 1024 * 1024 }]);
    expect(reset).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(prepare).not.toHaveBeenCalled();
    expect(busy.mock.calls.map(args => args[0])).toEqual([true, false]);
  });
});
