import { expect, describe, it } from "vitest";
import {
  booleanSolid,
  solidOperations,
  checkSolid,
  exampleBox,
  type MeshInput,
  type SectionVector,
} from "@math3d/core";
const a = exampleBox();
const move = (m: MeshInput, shift: SectionVector, k = 1) => ({
  ...m,
  positions: m.positions.map((x, i) => x * k + shift[i % 3]),
});
function compare(x: MeshInput, y: MeshInput, expected: number[]) {
  const before = JSON.stringify([x, y]);
  const rows = solidOperations.map((op) => booleanSolid(x, y, op));
  rows.forEach((r, i) => {
    expect(r.status, r.reason).toBe(expected[i] ? "valid" : "empty");
    expect(r.volume).toBeCloseTo(expected[i], 10);
    expect(r.sources).toHaveLength((r.mesh?.indices.length ?? 0) / 3);
    if (r.mesh) {
      expect(checkSolid(r.mesh).status).toBe("valid");
      expect(r.sources.every((s) => s.face >= 0 && s.face < r.inputs[s.operand === "A" ? 0 : 1].faces)).toBe(
        true,
      );
    } else expect(r.volume).toBe(0);
  });
  expect(JSON.stringify([x, y])).toBe(before);
  return rows;
}
describe("MK-N167–170 rational boundary operations", () => {
  it("splits intersecting triangles and rechecks all volume identities", () => {
    const b = move(a, [1, 0.5, 1]);
    const [u, i, d] = compare(a, b, [40.5, 7.5, 16.5]);
    expect(u.work.splits).toBeGreaterThan(0);
    expect(u.volume! + i.volume!).toBe(48);
    expect(d.volume! + i.volume!).toBe(24);
    expect(booleanSolid(b, a, "intersection").volume).toBe(i.volume);
    expect(booleanSolid(a, b, "union")).toEqual(u);
  });
  it("handles identical, coplanar, face-adjacent and disjoint solids", () => {
    compare(a, a, [24, 24, 0]);
    compare(a, move(a, [1, 0, 0]), [36, 12, 12]);
    compare(a, move(a, [2, 0, 0]), [48, 0, 24]);
    compare(a, move(a, [3, 0, 0]), [48, 0, 24]);
  });
  it("orients the cavity and preserves subtraction order", () => {
    const b = move(a, [0.5, 0.75, 1], 0.5);
    const d = compare(a, b, [24, 3, 21])[2];
    expect(checkSolid(d.mesh!).shells.map((s) => s.role)).toEqual(["material", "cavity"]);
    expect(booleanSolid(b, a, "difference").status).toBe("empty");
  });
  it("clips oblique tetrahedron faces independently of axis-aligned box logic", () => {
    const tetra = {
      positions: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
      indices: [0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3],
    };
    compare(tetra, move(tetra, [0.25, 0, 0]), [(2 - 0.75 ** 3) / 6, 0.75 ** 3 / 6, (1 - 0.75 ** 3) / 6]);
  });
  it("refuses invalid operands, incomplete searches and nonmanifold outputs", () => {
    for (const r of [
      booleanSolid(a, { ...a, indices: a.indices.slice(3) }, "union"),
      booleanSolid(a, a, "difference", 1),
      booleanSolid(a, move(a, [2, 3, 0]), "union"),
      booleanSolid(a, move(a, [2, 3, 4]), "union"),
    ]) {
      expect(r).toMatchObject({ status: "withheld", volume: null, mesh: null, sources: [] });
    }
    expect(() => booleanSolid(a, a, "bad" as never)).toThrow(/operation/);
    expect(() => booleanSolid(a, a, "union", 10000, AbortSignal.abort())).toThrow();
  });
});
