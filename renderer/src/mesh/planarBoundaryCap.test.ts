import { describe, expect, it } from "vitest";
import { appendPlanarBoundaryCap, preparePlanarBoundaryCap } from "./planarBoundaryCap";
import type { SurfaceMeshData } from "./surfaceMesh";
import { computeMeshTopologyInspector } from "./topologyInspector";

const makeMesh = (positions: number[], indices: number[]): SurfaceMeshData => ({
  label: "Boundary fixture",
  positions: Float32Array.from(positions),
  indices: Uint32Array.from(indices),
  source: { kind: "proceduralObjects" },
});

const openCube = () => makeMesh([
  0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0,
  0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1,
], [
  0, 2, 1, 0, 3, 2,
  0, 1, 5, 0, 5, 4,
  1, 2, 6, 1, 6, 5,
  2, 3, 7, 2, 7, 6,
  3, 0, 4, 3, 4, 7,
]);

describe("planar boundary cap", () => {
  it("adds two consistently oriented faces to a cube while preserving all source vertex attributes", () => {
    const mesh = { ...openCube(), normals: new Float32Array(24), uvs: new Float32Array(16), meanEdgeLength: 1 };
    const before = computeMeshTopologyInspector(mesh)!;
    expect(before).toMatchObject({ faceCount: 10, boundaryEdgeCount: 4, eulerCharacteristic: 1 });
    const [loop] = before.boundaryLoops;
    expect(loop).toMatchObject({ closed: true, edgeCount: 4 });

    const cap = preparePlanarBoundaryCap(mesh, loop);
    expect(cap.indices).toHaveLength(6);
    expect(cap.outline).toHaveLength(5);
    expect(cap.viewDirection.z).toBeGreaterThan(0);
    const capped = appendPlanarBoundaryCap(mesh, cap);
    expect(capped.positions).toBe(mesh.positions);
    expect(capped.normals).toBe(mesh.normals);
    expect(capped.uvs).toBe(mesh.uvs);
    expect(capped.meanEdgeLength).toBeNull();
    expect(capped.indices?.subarray(0, 30)).toEqual(mesh.indices);
    expect(capped.indices?.subarray(30)).toEqual(cap.indices);
    expect(computeMeshTopologyInspector(capped)).toMatchObject({
      faceCount: 12, boundaryEdgeCount: 0, nonManifoldEdgeCount: 0,
      watertight: true, eulerCharacteristic: 2, orientationConsistent: true,
    });
    expect(() => preparePlanarBoundaryCap(capped, loop)).toThrow(/no longer belongs/);
  });

  it("refuses warped, self-crossing and overlapping planar boundaries", () => {
    const mesh = openCube();
    const [loop] = computeMeshTopologyInspector(mesh)!.boundaryLoops;
    mesh.positions[6 * 3 + 2] = 1.5;
    expect(() => preparePlanarBoundaryCap(mesh, loop)).toThrow(/not planar/);
    mesh.positions.set([0, 1, 1, 1, 1, 1], 6 * 3);
    expect(() => preparePlanarBoundaryCap(mesh, loop)).toThrow(/crosses or overlaps itself/);

    const sheet = makeMesh([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], [0, 1, 2, 0, 2, 3]);
    expect(() => preparePlanarBoundaryCap(sheet, computeMeshTopologyInspector(sheet)!.boundaryLoops[0]))
      .toThrow(/overlap a coplanar face/);
  });

  it("caps a concave planar hole and leaves the other loop open", () => {
    const ring = [0, 0, 3, 0, 3, 3, 1.5, 1.5, 0, 3];
    const positions = [0, 1].flatMap(z => Array.from({ length: 5 }, (_, i) => [ring[i * 2], ring[i * 2 + 1], z]).flat());
    const indices = Array.from({ length: 5 }, (_, i) => {
      const next = (i + 1) % 5;
      return [i, next, next + 5, i, next + 5, i + 5];
    }).flat();
    const mesh = makeMesh(positions, indices);
    const before = computeMeshTopologyInspector(mesh)!;
    expect(before.boundaryLoops).toHaveLength(2);
    const cap = preparePlanarBoundaryCap(mesh, before.boundaryLoops[1]);
    const after = computeMeshTopologyInspector(appendPlanarBoundaryCap(mesh, cap))!;
    expect(cap.indices).toHaveLength(9);
    expect(after).toMatchObject({ faceCount: 13, boundaryEdgeCount: 5, eulerCharacteristic: 1, orientationConsistent: true });
    expect(after.boundaryLoops).toHaveLength(1);
  });
});
