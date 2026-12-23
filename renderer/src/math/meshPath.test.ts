import { expect, it } from "vitest";
import { meshPath } from "@math3d/core";
const square = { positions: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], indices: [0, 1, 2, 0, 2, 3] };
it("MK-N183–184 follows edges and breaks equal-distance ties by ID", () => {
  const r = meshPath(square, [1, 3]);
  expect(r.length).toBe(2);
  expect(r.targetChord).toBeCloseTo(Math.SQRT2);
  expect(r.path).toEqual([1, 0, 3]);
  expect(r.cumulative).toEqual([0, 1, 2]);
  expect(meshPath({ ...square, indices: [3, 2, 0, 2, 1, 0] }, [1, 3]).path).toEqual(r.path);
  expect(meshPath(square, [1, 1]).path).toEqual([1]);
});
it("MK-N185 scales and translates distances and honors the triangulation", () => {
  const r = meshPath({ ...square, positions: square.positions.map((v) => 3 * v + 7) }, [0, 2]);
  expect(r.length).toBeCloseTo(3 * Math.SQRT2);
  expect(meshPath({ ...square, indices: [0, 1, 3, 3, 1, 2] }, [1, 3]).length).toBeCloseTo(Math.SQRT2);
});
it("MK-N186 separates unused, unreachable and invalid vertices", () => {
  const mesh = {
    positions: [...square.positions, 4, 0, 0, 5, 0, 0, 4, 1, 0, 9, 9, 9],
    indices: [...square.indices, 4, 5, 6],
  };
  const r = meshPath(mesh, [2, 5]);
  expect(r.length).toBeNull();
  expect(r.unreachable).toBe(3);
  expect(r.path).toEqual([]);
  expect(r.distance.slice(-3)).toEqual([null, null, null]);
  for (const pair of [[1, 7], [1, -1], [1, 1.2], [1]]) expect(() => meshPath(mesh, pair)).toThrow(/vertex/);
  expect(() => meshPath(mesh, [1, 2], AbortSignal.abort())).toThrow();
});
