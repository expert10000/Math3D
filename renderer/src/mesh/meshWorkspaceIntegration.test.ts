import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { selectMeshExportSource } from "./meshExport";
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
  const context = { ...defaults, useCallback: (fn: unknown) => fn, ...overrides };
  const code = ts.transpileModule(`globalThis.callback = ${call.getText(ast)}`, {
    fileName: "callback.tsx", compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(code, context);
  return (context as typeof context & { callback: (...args: unknown[]) => unknown }).callback;
}
const preview: SurfaceMeshData = { label: "Preview", source: { kind: "proceduralObjects" }, positions: new Float32Array(9) };
const full: SurfaceMeshData = { ...preview, label: "Full", positions: new Float32Array(90) };

describe("Mesh workspace callback integration", () => {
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
