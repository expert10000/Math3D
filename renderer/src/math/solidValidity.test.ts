import { describe, it, expect } from "vitest";
import { checkSolid, exampleBox, combineIndexedMeshes as join, type MeshInput } from "@math3d/core";
const a = exampleBox();
const flip = (m: MeshInput) => ({ ...m, indices: [...m.indices].reverse() });
const shrink = (k: number) => ({ ...a, positions: a.positions.map((x) => x * k) });
const cavity = join(a, flip(shrink(0.5)), [0.5, 0.75, 1]);
describe("MK-N163–166 exact lattice solid validity", () => {
  it("tracks the exact volume, Euler data and orientation of the supplied coordinates", () => {
    for (const x of [0, 1e8]) {
      const r = checkSolid({ ...a, positions: a.positions.map((y) => y + x) });
      expect(r).toMatchObject({
        status: "valid",
        volume: 24,
        exactVolume: { numerator: "144", divisor: 6, exponent: 0 },
      });
      expect(r.shells[0]).toMatchObject({
        genus: 0,
        vertices: 8,
        edges: 18,
        faces: 12,
        role: "material",
        parent: null,
      });
      expect(r.signTests).toBeGreaterThan(0);
    }
    expect(checkSolid(shrink(0.125)).volume).toBe(24 / 512);
  });
  it("separates a one-ULP gap from exact touching", () => {
    expect(checkSolid(join(a, a, [2 + 2 ** -51, 0, 0]))).toMatchObject({ status: "valid", volume: 48 - 2 ** -47 });
    for (const shift of [2, 2 - 2 ** -52, 1, 0])
      expect(checkSolid(join(a, a, [shift, 0, 0]))).toMatchObject({ status: "invalid", volume: null });
  });
  it("reconstructs the direct parent and alternating material and cavity winding", () => {
    const r = checkSolid(join(cavity, shrink(0.25), [0.75, 1, 1.5]));
    expect(r.shells.map((s) => [s.depth, s.parent, s.role])).toEqual([
      [0, null, "material"],
      [1, 0, "cavity"],
      [2, 1, "material"],
    ]);
    expect(r.volume).toBe(21.375);
    expect(checkSolid(join(a, shrink(0.5), [0.5, 0.75, 1])).findings[0].reason).toMatch(/inward cavity/);
  });
  it("rejects open, reversed, degenerate, duplicate and pinched shells", () => {
    const corner = join(a, a, [2, 3, 4]);
    corner.indices = corner.indices.map((v) => (v === 8 ? 6 : v));
    for (const bad of [
      { ...a, indices: a.indices.slice(3) },
      flip(a),
      { ...a, indices: [...a.indices, 1, 1, 1] },
      { ...a, indices: [...a.indices, 0, 1, 2] },
      corner,
    ]) {
      expect(checkSolid(bad)).toMatchObject({ status: "invalid", volume: null, exactVolume: null });
    }
  });
  it("withholds material volume for exhausted budgets, rejects invalid recipes and cancels", () => {
    expect(checkSolid(cavity, 1)).toMatchObject({
      status: "unresolved",
      volume: null,
      search: { complete: false },
    });
    expect(() => checkSolid(a, 0)).toThrow(/budget/);
    expect(() => checkSolid(a, 500001)).toThrow(/budget/);
    expect(() => checkSolid(cavity, 10000, AbortSignal.abort())).toThrow();
  });
});
