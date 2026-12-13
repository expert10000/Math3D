import { describe, expect, it } from "vitest";
import { computeMeshFaceComponents } from "./meshFaceComponents";
import { measureMeshShellVolumes } from "./meshShellVolumes";
import { prepareMeshVertexSplit, splitMeshVertex } from "./meshVertexSplit";
import type { SurfaceMeshData } from "./surfaceMesh";
import { computeMeshTopologyInspector } from "./topologyInspector";

const pinched = (): SurfaceMeshData & { indices: Uint32Array; normals: Float32Array; uvs: Float32Array } => ({
  label: "Pinched tetrahedra", source: { kind: "proceduralObjects" },
  positions: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, -1, 0, 0, 0, -1, 0, 0, 0, -1),
  indices: Uint32Array.of(0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3, 0, 4, 5, 0, 6, 4, 0, 5, 6, 4, 6, 5),
  normals: Float32Array.from({ length: 21 }, (_, i) => (i + 1) / 32),
  uvs: Float32Array.from({ length: 14 }, (_, i) => (i + 1) / 16),
});

describe("split a vertex between two closed triangle fans", () => {
  it.each([0, 1] as const)("moves only the selected fan %s and preserves both shells", fan => {
    const mesh = pinched();
    const before = computeMeshTopologyInspector(mesh);
    expect(before).toMatchObject({
      nonManifoldVertexOrdinals: [0], nonManifoldVertexCount: 1, nonManifoldEdgeCount: 0,
      vertexCount: 7, edgeCount: 12, faceCount: 8, connectedComponentCount: 1, eulerCharacteristic: 3,
    });
    const plan = prepareMeshVertexSplit(mesh, 0);
    expect(plan.fans.map(slots => slots.length)).toEqual([3, 3]);
    const repaired = splitMeshVertex(mesh, plan, fan);
    const expectedSlots = fan === 0 ? [0, 3, 6] : [12, 15, 18];
    expect(repaired.indices).toEqual(mesh.indices.map((vertex, slot) => expectedSlots.includes(slot) ? 7 : vertex));
    expect(repaired.positions).toEqual(Float32Array.of(...mesh.positions, ...mesh.positions.subarray(0, 3)));
    expect(repaired.normals).toEqual(Float32Array.of(...mesh.normals, ...mesh.normals.subarray(0, 3)));
    expect(repaired.uvs).toEqual(Float32Array.of(...mesh.uvs, ...mesh.uvs.subarray(0, 2)));
    expect(mesh).toEqual(pinched());
    expect(computeMeshTopologyInspector(repaired)).toMatchObject({
      nonManifoldVertexOrdinals: [], nonManifoldVertexCount: 0, nonManifoldEdgeCount: 0, boundaryEdgeCount: 0,
      vertexCount: 8, edgeCount: 12, faceCount: 8, connectedComponentCount: 2, eulerCharacteristic: 4, watertight: true,
    });
    const volumes = (source: SurfaceMeshData) => measureMeshShellVolumes(
      source.positions, source.indices!, computeMeshFaceComponents(source.indices!, source.positions.length / 3),
    );
    expect(volumes(repaired)).toEqual(volumes(mesh));
    expect(volumes(repaired).map(shell => shell.signedVolume)).toEqual([1 / 6, 1 / 6]);
  });

  it("rejects a boundary fan, a branched link and a third closed fan", () => {
    const mesh = pinched();
    const open = Uint32Array.of(...mesh.indices.subarray(0, 12), ...mesh.indices.subarray(15));
    const branched = Uint32Array.of(...mesh.indices, 0, 1, 4);
    const third = {
      ...mesh, normals: null, uvs: null,
      positions: Float32Array.of(...mesh.positions, 1, 1, 0, 0, 1, 1, 1, 0, 1),
      indices: Uint32Array.of(...mesh.indices, 0, 7, 8, 0, 8, 9, 0, 9, 7),
    };
    for (const source of [{ ...mesh, indices: open }, { ...mesh, indices: branched }, third]) {
      expect(() => prepareMeshVertexSplit(source, 0)).toThrow("exactly two closed triangle fans");
    }
  });

  it("refuses a stale plan and nonindexed input", () => {
    const mesh = pinched();
    const plan = prepareMeshVertexSplit(mesh, 0);
    expect(() => splitMeshVertex({ ...mesh }, plan, 1)).toThrow("selected vertex has changed");
    expect(() => prepareMeshVertexSplit({ ...mesh, indices: null }, 0)).toThrow("current indexed mesh");
  });
});
