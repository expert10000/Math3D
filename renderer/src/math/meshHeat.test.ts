import { expect, it } from "vitest";
import { exampleBox, combineIndexedMeshes, meshHeat } from "@math3d/core";
import { periodicTorus } from "../graph2d/meshFixtures";
const triangle = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] };
it("MK-N179–182 matches the analytic Neumann triangle spectrum and impulse", () => {
  const r = meshHeat(triangle, [0, 0.25]);
  [0, 3, 9].forEach((n, i) => expect(r.modes[i].lambda).toBeCloseTo(n, 10));
  expect(r.values[0]).toBeCloseTo(2 + 4 * Math.exp(-9 * 0.25), 10);
  expect(r.values[1]).toBeCloseTo(2 - 2 * Math.exp(-9 * 0.25), 10);
  expect(r.maxResidual).toBeLessThan(1e-11);
  expect(r.orthogonality).toBeLessThan(1e-11);
  expect(meshHeat(triangle, [1, 0]).values).toEqual([0, 6, 0]);
});
it("preserves separate zero modes, no leakage and the equilibrium density", () => {
  const two = combineIndexedMeshes(triangle, triangle, [10, 0, 0]);
  const r = meshHeat(two, [4, 100]);
  expect(r.zeroCount).toBe(2);
  expect(r.values.slice(0, 3)).toEqual([0, 0, 0]);
  for (const v of r.values.slice(3)) expect(v).toBeCloseTo(2, 10);
  expect(r.total).toBeCloseTo(1, 12);
});
it("checks mass and energy over time and inverse-square scaling on the torus", () => {
  const t = periodicTorus(),
    r = meshHeat(t, [4, 1]);
  expect(r.history).toHaveLength(17);
  for (const [i, x] of r.history.entries()) {
    expect(x.total).toBeCloseTo(1, 9);
    if (i) expect(x.energy).toBeLessThanOrEqual(r.history[i - 1].energy + 1e-10);
  }
  const scaled = meshHeat({ ...t, positions: t.positions.map((x) => x * 2) }, [4, 4]);
  expect(scaled.gap * 4).toBeCloseTo(r.gap, 10);
  scaled.values.forEach((x, i) => expect(4 * x).toBeCloseTo(r.values[i], 9));
});
it("invalidates bad source, time, dimension and cancelled requests", () => {
  for (const args of [[-1, 1], [9, 1], [0, -1], [0, Infinity], [0]])
    expect(() => meshHeat(triangle, args)).toThrow();
  expect(() => meshHeat(combineIndexedMeshes(periodicTorus(), periodicTorus(), [12, 0, 0]), [0, 0])).toThrow(
    /64/,
  );
  expect(() => meshHeat(exampleBox(), [0, 1], AbortSignal.abort())).toThrow();
});
