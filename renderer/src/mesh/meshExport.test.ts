import { afterEach, describe, expect, it, vi } from "vitest";
import { exportMeshToGLB, exportMeshToOBJ, exportMeshToPLY, selectMeshExportSource } from "./meshExport";
import { loadSurfaceMeshFromFile, type SurfaceMeshData } from "./surfaceMesh";

const preview: SurfaceMeshData = { label: "preview", source: { kind: "proceduralObjects" },
  positions: Float32Array.from([0,0,0,1,0,0,0,1,0]), indices: Uint32Array.from([0,1,2]) };
const full: SurfaceMeshData = { ...preview, label: "source", positions: Float32Array.from([0,0,0,1,0,0,0,1,0,1,1,0]),
  indices: Uint32Array.from([0,1,2,1,3,2]) };
const retained = { previewMesh: preview, fullMesh: full };

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
describe("Mesh export source fidelity", () => {
  it("writes full-source vertex and index counts into GLB", async () => {
    let downloaded: Blob | null = null;
    vi.spyOn(URL, "createObjectURL").mockImplementation(blob => { downloaded = blob as Blob; return "blob:test"; });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.stubGlobal("document", { body: { appendChild() {} }, createElement: () => ({ style: {}, click() {}, remove() {} }) });
    vi.stubGlobal("FileReader", class {
      result: ArrayBuffer | null = null;
      onloadend: (() => void) | null = null;
      readAsArrayBuffer(blob: Blob) { void blob.arrayBuffer().then(bytes => { this.result = bytes; this.onloadend?.(); }); }
    });
    await exportMeshToGLB(selectMeshExportSource(preview, retained)!, "source.glb");
    const bytes = await downloaded!.arrayBuffer();
    const view = new DataView(bytes);
    expect(view.getUint32(0, true)).toBe(0x46546c67);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, view.getUint32(12, true))));
    const primitive = json.meshes[0].primitives[0];
    expect(json.accessors[primitive.attributes.POSITION].count).toBe(4);
    expect(json.accessors[primitive.indices].count).toBe(6);
  });
  it("defaults to retained source, permits explicit preview and ignores unrelated caches", () => {
    expect(selectMeshExportSource(preview, retained)).toBe(full);
    expect(selectMeshExportSource({ ...preview }, retained)).toBe(full);
    expect(selectMeshExportSource(full, retained, "preview")).toBe(preview);
    const other = { ...preview, positions: preview.positions.slice() };
    expect(selectMeshExportSource(other, retained)).toBe(other);
    expect(selectMeshExportSource(null, retained)).toBeNull();
  });
  it.each([["obj", exportMeshToOBJ], ["ply", exportMeshToPLY]] as const)("round-trips full source counts through %s", async (extension, exporter) => {
    let downloaded: Blob | null = null;
    vi.spyOn(URL, "createObjectURL").mockImplementation(blob => { downloaded = blob as Blob; return "blob:test"; });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.stubGlobal("document", { body: { appendChild() {} }, createElement: () => ({ style: {}, click() {}, remove() {} }) });
    exporter(selectMeshExportSource(preview, retained)!, `source.${extension}`);
    const result = await loadSurfaceMeshFromFile([new File([downloaded!], `source.${extension}`)], { mergeVertices: true });
    expect(result.positions.length / 3).toBe(4);
    expect(result.indices?.length / 3).toBe(2);
    expect(Math.max(...result.positions)).toBe(1);
  });
});
