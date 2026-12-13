import { describe, expect, it } from "vitest";
import { MeshDocumentAdapter } from "./meshDocumentAdapter";
import { computeMeshFaceComponents } from "./meshFaceComponents";
import { meshReportGeometry } from "./meshReportBundle";
import { measureMeshShellVolumes } from "./meshShellVolumes";
import { prepareMeshShellWinding, reverseMeshShellWinding } from "./meshShellWinding";
import type { SurfaceMeshData } from "./surfaceMesh";

const mesh: SurfaceMeshData = {
  label: "Opposite tetrahedra",
  positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 3, 0, 0, 4, 0, 0, 3, 1, 0, 3, 0, 1]),
  indices: Uint32Array.from([0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3, 4, 5, 6, 4, 7, 5, 5, 7, 6, 6, 7, 4]),
  normals: Float32Array.from({ length: 24 }, (_, i) => (1 + i) / 32),
  uvs: Float32Array.from({ length: 16 }, (_, i) => i / 16),
  source: { kind: "proceduralObjects" },
};

function inspect(source: SurfaceMeshData) {
  const groups = computeMeshFaceComponents(source.indices!, source.positions.length / 3);
  return { groups, volumes: measureMeshShellVolumes(source.positions, source.indices!, groups) };
}

function planSecond(source: SurfaceMeshData) {
  const { groups, volumes } = inspect(source);
  const { offset, faceCount } = groups.components[1];
  return prepareMeshShellWinding(source, groups.faces.subarray(offset, offset + faceCount), volumes[1]);
}

describe("reverse selected shell winding", () => {
  it("reverses only the selected indices and normals and restores their exact resource in one Undo", () => {
    const adapter = MeshDocumentAdapter.fromMesh(mesh);
    const before = adapter.document();
    const plan = planSecond(mesh);
    expect(plan.signedVolume).toBe(-1 / 6);
    const reversed = reverseMeshShellWinding(mesh, plan);
    expect(reversed.indices).toEqual(Uint32Array.from([
      0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3, 4, 6, 5, 4, 5, 7, 5, 6, 7, 6, 4, 7,
    ]));
    expect(reversed.positions).toBe(mesh.positions);
    expect(reversed.uvs).toBe(mesh.uvs);
    expect(reversed.normals).toEqual(mesh.normals!.map((value, i) => i < 12 ? value : -value));
    expect(inspect(reversed).volumes.map(volume => volume.signedVolume)).toEqual([1 / 6, 1 / 6]);
    const metrics = meshReportGeometry(reversed).geometry;
    expect(metrics.find(row => row.quantity === "Net signed shell contribution")?.value).toBe(1 / 3);
    expect(metrics.some(row => row.quantity === "Winding cancellation")).toBe(false);

    const edited = adapter.replaceMesh(reversed, "face-edit", { traceOperation: "mesh-topology:face-reverse-winding" });
    expect(edited.identity.id).toBe(before.identity.id);
    expect(adapter.history().undoDepth).toBe(1);
    expect(edited.source.resource.checksum).not.toBe(before.source.resource.checksum);
    expect(adapter.undo()?.source.resource.checksum).toBe(before.source.resource.checksum);
    expect(adapter.mesh()).toMatchObject({ positions: mesh.positions, indices: mesh.indices, normals: mesh.normals, uvs: mesh.uvs });
  });

  it("refuses shared vertices, open or inconsistent shells, and a draft from another source", () => {
    const shared = {
      ...mesh,
      positions: Float32Array.from([...mesh.positions.slice(0, 12), 0, 0, 0, -1, 0, 0, 0, -1, 0, 0, 0, -1]),
      indices: mesh.indices!.map(index => index === 4 ? 0 : index),
    };
    expect(inspect(shared).volumes[1].reason).toBeNull();
    expect(() => planSecond(shared)).toThrow("This shell shares indexed vertices");

    const open = { ...mesh, indices: mesh.indices!.slice(0, -3) };
    expect(() => planSecond(open)).toThrow("requires a closed, consistently wound indexed shell");
    const inconsistentIndices = mesh.indices!.slice();
    [inconsistentIndices[13], inconsistentIndices[14]] = [inconsistentIndices[14], inconsistentIndices[13]];
    expect(() => planSecond({ ...mesh, indices: inconsistentIndices })).toThrow("requires a closed, consistently wound indexed shell");
    expect(() => reverseMeshShellWinding({ ...mesh }, planSecond(mesh))).toThrow("The selected shell changed");
  });
});
