import { describe, expect, it } from "vitest";
import { computeMeshDifferentialGeometry, MESH_CURVATURE_WARNING } from "./meshDifferentialGeometry";
import type { SurfaceMeshData } from "./surfaceMesh";

const tetrahedron = (): SurfaceMeshData => ({
  label: "Tetrahedron",
  positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]),
  indices: Uint32Array.from([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]),
  normals: null,
  source: { kind: "proceduralObjects" },
});

describe("Mesh curvature with non-finite coordinates", () => {
  it("excludes the pinched vertex of two closed sheets from curvature values", () => {
    const mesh: SurfaceMeshData = { label: "Pinched tetrahedra", source: { kind: "proceduralObjects" },
      positions: Float32Array.from([0,0,0,1,0,0,0,1,0,0,0,1,-1,0,0,0,-1,0,0,0,-1]),
      indices: Uint32Array.from([0,2,1,0,1,3,0,3,2,1,2,3,0,4,5,0,6,4,0,5,6,4,6,5]) };
    const result = computeMeshDifferentialGeometry(mesh)!;
    expect(result.warningMask[0] & MESH_CURVATURE_WARNING.NON_MANIFOLD).not.toBe(0);
    expect(result.validMask[0]).toBe(0);
    expect(result.summary.nonManifoldVertexCount).toBeGreaterThan(0);
  });
  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "masks an invalid component containing %s without changing finite curvature",
    coordinate => {
      const valid = tetrahedron();
      const baseline = computeMeshDifferentialGeometry(valid)!;
      expect(baseline.summary.validVertexCount).toBeGreaterThan(0);
      const mixed: SurfaceMeshData = {
        ...valid,
        positions: Float32Array.from([...valid.positions, coordinate, 0, 0, 2, 0, 0, 2, 1, 0]),
        indices: Uint32Array.from([...valid.indices!, 4, 5, 6]),
      };
      const result = computeMeshDifferentialGeometry(mixed)!;

      expect(result.summary.faceCount).toBe(4);
      expect(result.summary.invalidFaceCount).toBe(1);
      expect(result.summary.validVertexCount).toBe(baseline.summary.validVertexCount);
      expect(result.validMask.slice(0, 4)).toEqual(baseline.validMask);
      expect(result.K.slice(0, 4)).toEqual(baseline.K);
      expect(result.H.slice(0, 4)).toEqual(baseline.H);
      for (let index = 4; index <= 6; index += 1) {
        expect(result.validMask[index]).toBe(0);
        expect(result.directionValidMask[index]).toBe(0);
        expect(result.warningMask[index] & MESH_CURVATURE_WARNING.DEGENERATE).not.toBe(0);
        expect(Number.isNaN(result.K[index])).toBe(true);
        expect(Number.isNaN(result.H[index])).toBe(true);
      }
    },
  );

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "returns no curvature result when %s invalidates the only face",
    coordinate => {
      const mesh: SurfaceMeshData = {
        label: "Invalid triangle",
        positions: Float32Array.from([0, 0, 0, 1, coordinate, 0, 0, 1, 0]),
        indices: Uint32Array.from([0, 1, 2]),
        normals: null,
        source: { kind: "proceduralObjects" },
      };
      expect(computeMeshDifferentialGeometry(mesh)).toBeNull();
    },
  );
});
