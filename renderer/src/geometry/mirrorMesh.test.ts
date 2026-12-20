import { describe, expect, it } from "vitest";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { reflectGeometryMeshShape, reflectGeometryPoint } from "./mirrorMesh";

describe("Geometry mirror", () => {
  it("reflects an asymmetric world-space shape, preserves winding, and keeps the source buffers intact", () => {
    const source: SurfaceMeshData = {
      label: "Asymmetric tetrahedron", source: { kind: "proceduralObjects" },
      positions: Float32Array.of(2, 0, 3, 5, 0, 3, 2, 2, 3, 2, 0, 7),
      indices: Uint32Array.of(0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3),
    };
    const pivot = { x: 2, y: 0, z: 3 };
    const normal = { x: 0, y: 0, z: 1 };
    const mirrored = reflectGeometryMeshShape(source, pivot, normal);
    expect(Array.from(mirrored.positions)).toEqual([0, 0, 0, 3, 0, 0, 0, 2, 0, 0, 0, -4]);
    expect(Array.from(mirrored.indices!)).toEqual([0, 1, 2, 0, 3, 1, 0, 2, 3, 1, 3, 2]);
    expect(reflectGeometryPoint(pivot, { x: 0, y: 0, z: 1 }, normal)).toEqual({ x: 2, y: 0, z: -1 });
    expect(Array.from(source.positions)).toEqual([2, 0, 3, 5, 0, 3, 2, 2, 3, 2, 0, 7]);
    expect(Array.from(source.indices!)).toEqual([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]);
  });

  it("reflects across a tilted plane and reverses unindexed triangles", () => {
    const source: SurfaceMeshData = {
      label: "Triangle", source: { kind: "proceduralObjects" },
      positions: Float32Array.of(0, 0, 0, 2, 0, 0, 0, 0, 3), indices: null,
    };
    const axis = Math.SQRT1_2;
    const mirrored = reflectGeometryMeshShape(source, { x: 0, y: 0, z: 0 }, { x: axis, y: axis, z: 0 });
    expect(mirrored.positions[3]).toBeCloseTo(0);
    expect(mirrored.positions[4]).toBeCloseTo(-2);
    expect(mirrored.indices).toEqual(Uint32Array.of(0, 2, 1));
  });
});
