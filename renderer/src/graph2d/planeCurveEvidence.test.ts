import { it, expect } from "vitest";
import { curveTerms, localCone, validTerms } from "./planeCurveEvidence";
it("GC20 canonicalizes without inferring branch type from a repeated tangent", () => {
  const cone = (s: string) => localCone(curveTerms(s));
  expect(cone("x^2+y^2-1").singular).toBe(false);
  expect(cone("y^2-x^2*(x+1)").cone).toEqual([
    [0, 2, 1],
    [2, 0, -1],
  ]);
  expect(cone("y^2-x^3")).toEqual(cone("y^2-x^4"));
  expect(cone("y^2-2*x^2").cone).toEqual([
    [0, 2, 1],
    [2, 0, -2],
  ]);
  for (const s of ["sin(x)", "x^9", "x^8*y", "1/x", "1000001*x", "x-x"])
    expect(() => curveTerms(s)).toThrow();
  expect(
    validTerms([
      [0, 1, 1],
      [0, 1, 2],
    ]),
  ).toBe(false);
});
