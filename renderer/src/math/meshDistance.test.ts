import { expect, it } from "vitest";
import { meshDistance } from "@math3d/core";
import { periodicTorus } from "../graph2d/meshFixtures";
const triangle = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] };
it("MK-N191 checks implicit mass, a known unit gradient and source gauge", () => {
  const r = meshDistance(triangle, [0, 1, 1]);
  expect(r.total).toBeCloseTo(1, 10);
  expect(r.estimate[0]).toBe(0);
  expect(r.targetEstimate).toBeCloseTo(Math.SQRT1_2, 10);
  expect(r.targetEdge).toBe(1);
  expect(r.outside).toBe(2);
  expect(r.heatResidual).toBeLessThan(1e-9);
  expect(r.poissonResidual).toBeLessThan(1e-9);
});
it("MK-N192 respects scale, orientation and target independence", () => {
  const torus = periodicTorus();
  const a = meshDistance(torus, [4, 17, 1.5]);
  const b = meshDistance(
    { positions: torus.positions.map((x) => 3 * x + 2), indices: torus.indices.slice().reverse() },
    [4, 11, 1.5],
  );
  expect(b.time).toBeCloseTo(9 * a.time, 8);
  a.estimate.forEach((v, i) => expect(b.estimate[i]).toBeCloseTo(3 * v!, 6));
  expect(a.flatFaces).toBe(0);
});
it("MK-N193 isolates disconnected components and avoids the dense mode limit", () => {
  const multi = {
    positions: [...triangle.positions, 10, 0, 0, 50, 0, 0, 10, 40, 0],
    indices: [0, 1, 2, 3, 4, 5],
  };
  const a = meshDistance(multi, [0, 4, 1]);
  expect(a.targetEstimate).toBeNull();
  expect(a.estimate.slice(3)).toEqual([null, null, null]);
  expect(a.time).toEqual(meshDistance(triangle, [0, 1, 1]).time);
  const positions: number[] = [],
    indices: number[] = [];
  for (let y = 0; y < 9; y++)
    for (let x = 0; x < 9; x++) {
      positions.push(x, y, 0);
      const i = y * 9 + x;
      if (x < 8 && y < 8) indices.push(i, i + 1, i + 10, i, i + 10, i + 9);
    }
  const grid = meshDistance({ positions, indices }, [0, 80, 1]);
  expect(grid.estimate.length).toBe(81);
  expect(Math.abs(grid.targetEstimate! - Math.hypot(8, 8))).toBeLessThan(1);
  expect(grid.total).toBeCloseTo(1, 7);
});
it("keeps the heat and Poisson residuals resolved across dyadic scales", () => {
  for (const exponent of [-280, -24, 0, 24]) {
    const scale = 2 ** exponent;
    const mesh = {
      ...triangle,
      positions: triangle.positions.map((coordinate) => (coordinate + 2) * scale),
    };
    const result = meshDistance(mesh, [0, 1, 1]);
    expect(result.targetEstimate! / scale).toBeCloseTo(Math.SQRT1_2, 10);
    expect(result.targetEdge! / scale).toBe(1);
    expect(result.total).toBeCloseTo(1, 10);
    expect(result.heatResidual).toBeLessThan(1e-9);
    expect(result.poissonResidual).toBeLessThan(1e-9);
  }
});
it("MK-N194 withholds invalid or unresolved heat solves", () => {
  for (const settings of [
    [0, 1, 0],
    [0, 2, NaN],
    [1, 0, -1],
    [0, 1],
    [0, 3, 1],
    [1, 0, Number.MAX_VALUE],
  ])
    expect(() => meshDistance(triangle, settings)).toThrow();
  expect(() => meshDistance(triangle, [0, 2, 1], AbortSignal.abort())).toThrow();
});
