import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { selectMeshExportSource } from "./meshExport";
import { captureMeshOperationSourceGuard } from "./meshOperationSourceGuard";
import type { SurfaceMeshData } from "./surfaceMesh";

// Exercise the production callbacks without booting unrelated App workspaces.
const filename = new URL("../App.tsx", import.meta.url);
const source = readFileSync(filename, "utf8");
const ast = ts.createSourceFile("App.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const callbacks = new Map<string, ts.CallExpression>();
function visit(node: ts.Node) {
  if (ts.isVariableDeclaration(node) && node.initializer && ts.isCallExpression(node.initializer)) {
    callbacks.set(node.name.getText(ast), node.initializer);
  }
  ts.forEachChild(node, visit);
}
visit(ast);
function callback(name: string, overrides: Record<string, unknown>) {
  const call = callbacks.get(name)!;
  const defaults = Object.fromEntries((call.arguments[1] as ts.ArrayLiteralExpression).elements.map(node => [node.getText(ast), vi.fn()]));
  const context = { ...defaults, useCallback: (fn: unknown) => fn, useScopedCallback: (fn: unknown) => fn, ...overrides };
  const code = ts.transpileModule(`globalThis.callback = ${call.getText(ast)}`, {
    fileName: "callback.tsx", compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(code, context);
  return (context as typeof context & { callback: (...args: unknown[]) => unknown }).callback;
}
const preview: SurfaceMeshData = { label: "Preview", source: { kind: "proceduralObjects" }, positions: new Float32Array(9) };
const full: SurfaceMeshData = { ...preview, label: "Full", positions: new Float32Array(90) };

const singleStageOperations = ["Repair", "RepairValidate", "Remesh", "CleanNormals", "Decimate", "Smooth", "Validate"];
function operationHarness(operation: string) {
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
  const worker = vi.fn(() => new Promise((finish, fail) => { stages.push({ finish, fail }); }));
  const run = callback(`handleMeshOperation${operation}`, {
    meshOperationBusy: false, cgalHealthState: { ok: true },
    getMeshForMeshOperation: () => mesh, buildActiveMeshLabel: () => "Mesh",
    meshDocumentAdapterRef: sourceRef, captureMeshOperationSource: capture,
    setMeshOperationBusy: busy, setMeshOperationError: error,
    meshOperationOutputModeForRequest: "replace", meshOperationAnalysisKey: () => "mesh-key",
    runMeshOperation: worker,
    summarizeMeshOperationResult: (result: { status: string }) => ({ validation: {}, status: result.status, timestamp: 1 }),
    applyMeshOperationResultToSurfaceMesh: apply, publishMeshOperationResult: publish,
    setMeshOperationLastValidation: validation, setSurfaceMeshTopologyStatus: vi.fn(),
  });
  const result = (status = "success") => ({ status, resultMesh: status === "success" ? mesh : null,
    before: { faceCount: 1 }, after: { faceCount: 1 }, warnings: [], errors: [{ message: "Worker failed" }] });
  const switchSource = () => { sourceRef.current = { sourceGeneration: () => ({ ...sourceA, documentId: "mesh:b" }) }; };
  return { run, stages, result, switchSource, sourceRef, publicationRef, apply, publish, validation, error, busy, worker };
}

describe("Mesh workspace callback integration", () => {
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
