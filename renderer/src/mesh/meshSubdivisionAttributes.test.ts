import { describe, expect, it } from "vitest";
import { subdivideSurfaceMesh } from "./meshOps";
import type { SurfaceMeshData } from "./surfaceMesh";

const mesh: SurfaceMeshData = { label: "UV triangle", source: { kind: "proceduralObjects" },
  positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), indices: Uint32Array.from([0, 1, 2]),
  uvs: Float32Array.from([0, 0, 1, 0, 0, 1]) };

describe("subdivision attributes", () => {
  it("interpolates UVs through multiple subdivisions and leaves the source unchanged", () => {
    const result = subdivideSurfaceMesh(mesh, 2);
    expect(result.uvs?.length).toBe(result.positions.length / 3 * 2);
    for (let index = 0; index < result.positions.length / 3; index++) {
      expect(result.uvs![index * 2]).toBeCloseTo(result.positions[index * 3]);
      expect(result.uvs![index * 2 + 1]).toBeCloseTo(result.positions[index * 3 + 1]);
    }
    expect(mesh.uvs?.length).toBe(6);
  });
  it("drops an already malformed UV attribute", () => {
    expect(subdivideSurfaceMesh({ ...mesh, uvs: new Float32Array(2) }).uvs).toBeNull();
  });
});
