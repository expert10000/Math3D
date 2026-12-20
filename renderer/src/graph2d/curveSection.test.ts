import { it, expect } from "vitest";
import { curveSection, archiveSection, restoreSection, type SectionInput } from "./curveSection";
const circle = { source: "x^2+y^2-1", x: 0, y: 0, dx: 1, dy: 0, min: -4, max: 4 };
const cut = (source: string, other: Partial<SectionInput> = {}) =>
  curveSection({ ...circle, source, ...other });
it("GC-31 restricts exactly and handles constant and contained lines separately", () => {
  expect(curveSection(circle).coefficients).toEqual(["-1", "0", "1"]);
  expect(cut("x*y").status).toBe("line component");
  expect(cut("y+2").roots).toEqual([]);
  expect(cut(circle.source, { x: 1, dx: 0, dy: 1 }).roots).toMatchObject([{ order: 2, t: 0, point: [1, 0] }]);
});
it("GC-32 isolates roots between samples including negative leading coefficients", () => {
  for (const s of ["x^2-2", "2-x^2"]) {
    const { roots, denominator } = cut(s);
    expect(roots).toHaveLength(2);
    roots.forEach((v, i) => {
      const t = i ? Math.SQRT2 : -Math.SQRT2;
      expect(v.exact).toBe(false);
      expect(Number(v.lo) / Number(denominator)).toBeLessThan(t);
      expect(Number(v.hi) / Number(denominator)).toBeGreaterThan(t);
      expect(v.order).toBe(1);
    });
  }
});
it("GC-33 counts signed endpoint hits once and obtains repeated orders from the gcd chain", () => {
  const { roots } = cut("(x+2)^3*x^2*(x-1)^2*(x-2)", { min: -2, max: 2 });
  expect(roots.map((r) => [r.t, r.order])).toEqual([
    [-2, 3],
    [0, 2],
    [1, 2],
    [2, 1],
  ]);
  expect(cut("(x^2-2)^3").roots.map((r) => r.order)).toEqual([3, 3]);
  expect(cut("x^8", { min: 0 }).roots[0].order).toBe(8);
});
it("GC-34 reverses marker order without changing physical intersections", () => {
  const a = curveSection(circle),
    b = curveSection({ ...circle, dx: -1 });
  expect(a.roots.map((r) => r.point)).toEqual(b.roots.map((r) => r.point).reverse());
  expect(cut("x^2+y^2+1").roots).toEqual([]);
});
it("GC-35/36 verifies the original section and rejects altered roots or invalid domains", () => {
  const raw = archiveSection(circle);
  expect(restoreSection(raw, circle.source)).toEqual(curveSection(circle));
  expect(() => restoreSection(raw, "x")).toThrow();
  expect(() => restoreSection(raw.replace('"order":1', '"order":2'), circle.source)).toThrow();
  for (const options of [{ dx: 0 }, { dx: NaN }, { dy: 101 }, { min: 4 }, { max: 0.2 }])
    expect(() => curveSection({ ...circle, ...options })).toThrow();
});
