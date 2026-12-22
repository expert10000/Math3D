import { it, expect } from "vitest";
import { boundImplicitArea, verifyImplicitArea } from "./implicitArea";
const box = { xmin: -2, xmax: 2, ymin: -2, ymax: 2, depth: 7 };
const circle = "x^2+y^2-1";
const cut = (source: string, depth = 7) => boundImplicitArea(source, { ...box, depth }).summary;
it("GC-43 encloses the unit disk with nested dyadic bounds", () => {
  let low = 0,
    high = 16;
  for (let d = 1; d <= 8; d++) {
    const a = cut(circle, d);
    expect(a.negative.min).toBeLessThan(Math.PI);
    expect(a.negative.max).toBeGreaterThan(Math.PI);
    expect(a.negative.min).toBeGreaterThanOrEqual(low);
    expect(a.negative.max).toBeLessThanOrEqual(high);
    expect(a.negative.min + a.positive.min + a.unresolvedArea).toBe(16);
    low = a.negative.min;
    high = a.negative.max;
  }
  expect(high - low).toBeLessThan(0.15);
});
it("GC-44 handles odd powers, negative coefficients and translated windows", () => {
  const a = cut("x*y"),
    b = cut("1-y^2-x^2");
  expect(a.negative.min).toBeLessThan(8);
  expect(a.negative.max).toBeGreaterThan(8);
  expect(b.positive).toEqual(cut(circle).negative);
  const shifted = { xmin: 997, xmax: 1000, ymin: -2, ymax: 2, depth: 5 };
  expect(boundImplicitArea("x^6*y^2+1", shifted).summary.positive.min).toBe(12);
  expect(boundImplicitArea("x-998", shifted).summary.negative).toMatchObject({ min: 3.75, max: 4.125 });
});
it("GC-45 never fills a missed thin ring from corner signs", () => {
  const a = cut("(x^2+y^2-1)*(100*x^2+100*y^2-101)");
  expect(a.negative.max).toBeGreaterThan(Math.PI / 100);
  expect(a.negative.min).toBeLessThanOrEqual(Math.PI / 100);
  expect(a.unresolvedArea).toBeGreaterThan(0);
});
it("GC-46 caps subdivision without discarding uncertain cells", () => {
  const { leaves, grid, summary } = boundImplicitArea("(x-y)^8", { ...box, depth: 8 });
  expect(summary.limited).toBe(true);
  expect(summary.visited).toBeLessThanOrEqual(8193);
  expect(leaves.reduce((s, c) => s + c.size ** 2, 0)).toBe(grid ** 2);
  expect(summary.negative.min).toBe(0);
  expect(summary.positive.max).toBe(16);
});
it("GC-47/48 validates the source, domain, and recomputed summary", () => {
  const a = cut(circle),
    raw = JSON.stringify(a);
  expect(verifyImplicitArea(raw, circle, box)).toEqual(a);
  for (const edit of [{ xmin: 2 }, { ymax: NaN }, { depth: 1.5 }, { depth: 9 }, { xmin: -1001 }])
    expect(() => boundImplicitArea(circle, { ...box, ...edit })).toThrow();
  for (const bad of ["sin(x)", "x^9", "x^8*y^2+1", "x-x"]) expect(() => cut(bad)).toThrow();
  expect(() => verifyImplicitArea(raw, "x", box)).toThrow();
  expect(() => verifyImplicitArea(raw, circle, { ...box, depth: 6 })).toThrow();
  expect(() => verifyImplicitArea(raw.replace('"lower":', '"lower":9'), circle, box)).toThrow();
  expect(() => verifyImplicitArea(raw + " ".repeat(33000), circle, box)).toThrow();
});
