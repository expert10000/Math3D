import { expect, it } from "vitest";
import { meshHarmonic } from "@math3d/core";
import { periodicTorus } from "../graph2d/meshFixtures";
const square = { positions: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], indices: [0, 1, 2, 0, 2, 3] };
it("MK-N187–188 solves the square and checks the energy identity", () => {
  const r = meshHarmonic(square, [0, 2]);
  expect(r.potential).toEqual([0, 0.5, 1, 0.5]);
  expect(r.flux).toEqual([-0.5, 0, 0.5, 0]);
  expect(r.energy).toEqual(0.5);
  expect(r.conductance).toBe(r.energy);
  expect(r.balance).toBe(0);
});
it("MK-N189 swaps pins and preserves conductance under scaling", () => {
  const torus = periodicTorus(),
    a = meshHarmonic(torus, [1, 22]);
  const b = meshHarmonic({ ...torus, positions: torus.positions.map((x) => x * 5) }, [22, 1]);
  expect(a.conductance).toBeCloseTo(b.conductance, 8);
  a.potential.forEach((v, i) => expect(v! + b.potential[i]!).toBeCloseTo(1, 8));
  expect(a.history.at(-1)).toBeLessThan(1e-9);
  expect(a.history.length).toBe(a.iterations + 1);
  expect(a.balance).toBeLessThan(1e-8);
});
it("MK-N190 withholds unpinned components and rejects incompatible pins", () => {
  const m = {
    positions: [...square.positions, 4, 0, 0, 5, 0, 0, 4, 1, 0],
    indices: [...square.indices, 4, 5, 6],
  };
  expect(meshHarmonic(m, [1, 3]).potential.slice(4)).toEqual([null, null, null]);
  for (const p of [
    [1, 1],
    [1, 4],
  ])
    expect(() => meshHarmonic(m, p)).toThrow(/distinct pins/);
  expect(() => meshHarmonic(m, [0, 2], AbortSignal.abort())).toThrow();
});
it("retains physical overshoot for an obtuse triangle", () => {
  const r = meshHarmonic({ positions: [0, 0, 0, 1, 0, 0, 2, 1, 0], indices: [0, 1, 2] }, [0, 1]);
  expect(r.potential[2]).toBeCloseTo(2);
  expect(r.overshoot).toBe(1);
});
