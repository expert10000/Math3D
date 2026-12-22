import { expect, it } from "vitest";
import {
  greenComparison,
  greenStudy,
  greenRecipe,
  verifyGreenRecipe,
} from "./regionIntegrals";
import { integrateRegion } from "./regionStudy";
import { boundImplicitArea } from "./implicitArea";
const b = (s: string) =>
  boundImplicitArea(s, { xmin: -2, xmax: 2, ymin: -2, ymax: 2, depth: 6 });
const r = integrateRegion(b("x^2+y^2-1"), "negative", {
  source: "4*x^2+4*y^2-1",
  operation: "difference",
  sign: "negative",
});
const f = { density: "1", p: "-y", q: "x" };
it("GC61–64 clockwise walls subtract from circulation and flux", () => {
  const a = greenStudy(r, f);
  expect(a.loops).toHaveLength(2);
  expect(a.loops.some((l) => l.circulation < 0)).toBe(true);
  expect(a.circulation).toBeCloseTo(2 * r.measures.area, 10);
  expect(a.flux).toBeCloseTo(0);
  expect(a.integral).toBeCloseTo(r.measures.area, 10);
  const radial = greenStudy(r, { density: "x^2", p: "x", q: "y" });
  expect(radial.integral).toBeCloseTo(r.measures.Iyy, 10);
  expect(radial.flux).toBeCloseTo(2 * r.measures.area, 10);
  expect(radial.fluxResidual).toBeCloseTo(0, 10);
});
it("GC64 covers clipped walls and degree-eight fields", () => {
  const a = greenStudy(integrateRegion(b("x"), "positive"), {
    density: "x",
    p: "x^8+y^3",
    q: "x*y^2",
  });
  expect(a.integral).toBeCloseTo(8);
  expect(a.firstX).toBeCloseTo(32 / 3);
  expect(a.loops[0].clipped).toBe(true);
  expect(a.fluxResidual).toBeCloseTo(0, 8);
  expect(a.curlResidual).toBeCloseTo(0, 8);
});
it("GC65 compares two grids and rejects tampering or ambiguity", () => {
  expect(greenComparison(r, f).coarse?.grid).toBe(32);
  const raw = greenRecipe(r, f);
  expect(verifyGreenRecipe(r, raw)).toEqual(f);
  expect(() => verifyGreenRecipe(r, raw.replace('"-y"', '"y"'))).toThrow();
  expect(() => greenStudy(integrateRegion(b("x*y"), "positive"), f)).toThrow(
    /ambiguous/,
  );
  expect(() => greenStudy(r, { ...f, p: "1/x" })).toThrow();
});
