import { expect, it } from "vitest";
import { nativeReference, compareReference, readReferenceFile } from "./wolframSpectral";
it("GC19 attributes an incorrect helix sign to one comparison only", () => {
  const w = nativeReference("curveinvariants");
  expect(w.series.rightK[0]).toBeCloseTo(0.8);
  expect(w.series.leftTorsion[1]).toBeCloseTo(-0.4);
  expect(w.series.doubleLength[0]).toBeCloseTo(4 * Math.PI, 10);
  expect(w.series.nodeVisits.map(x=>x+0)).toEqual([0, 0, -2, 2, 0, 0, 2, 2].map(Number));
  expect(compareReference("curveinvariants", w).passes).toBe(true);
  w.series.rightTorsion[2] *= -1;
  const r = compareReference("curveinvariants", w);
  expect(r.groups.filter((g) => !g.passes).map((g) => g.field)).toEqual(["rightTorsion"]);
  expect(r.groups.find((g) => !g.passes)?.worst.index).toBe(2);
  expect(() => compareReference("curveinvariants", { ...w, digits: 15 })).toThrow();
  expect(() =>
    readReferenceFile("curveinvariants", JSON.stringify({ result: { wire: w }, verified: true })),
  ).toThrow();
});
