import { it, expect } from "vitest";
import { curveSection } from "./curveSection";
import { sectionSigns, archiveSigns, replaySigns } from "./sectionSigns";
const line = { source: "x^2+y^2-1", x: 0, y: 0, dx: 1, dy: 0, min: -4, max: 4 };
const cut = (source: string, options: Partial<typeof line> = {}) =>
  sectionSigns(curveSection({ ...line, source, ...options }));
it("GC-37 separates open signs, tangency, endpoints and whole-line zeroes", () => {
  const a = cut(line.source);
  expect(a.spans.map((s) => s.sign)).toEqual(["positive", "negative", "positive"]);
  expect(a.negative.length).toBe(2);
  expect(a.positive.length).toBe(6);
  expect(cut("x^2").spans.map((s) => s.sign)).toEqual(["positive", "positive"]);
  expect(cut("x^2-16").negative.length).toBe(8);
  expect(cut("x*y").zero.length).toBe(8);
  expect(cut("y-1").negative.length).toBe(8);
});
it("GC-38 encloses irrational boundaries and keeps the sign of a negated polynomial", () => {
  const a = cut("x^2-2"),
    b = cut("2-x^2");
  expect(a.negative.length).toBeLessThan(2 * Math.SQRT2);
  expect(a.negative.maxLength).toBeGreaterThan(2 * Math.SQRT2);
  expect(BigInt(a.negative.upper) - BigInt(a.negative.lower)).toBe(2n);
  expect(a.negative).toEqual(b.positive);
  expect(a.zero.maxLength).toBe(0);
  expect(a.spans.filter((s) => s.sign === "unresolved")).toHaveLength(2);
});
it("GC-39 measures in world units, preserving length under direction reversal and rescaling", () => {
  const a = cut("x-3", { dx: 3, dy: 4 }),
    b = cut("x-3", { dx: -6, dy: -8, min: -2, max: 2 });
  expect(a.negative.length).toBe(25);
  expect(a.positive.length).toBe(15);
  expect(b.negative).toMatchObject({ length: 25, maxLength: 25 });
  expect(b.spans[0].sign).toBe("positive");
});
it("GC-40 covers every parameter tick without claiming sign in an isolating box", () => {
  for (const source of ["x^2-2", "(x^2-2)^3", "(x-1)^2*(x+3)^3", "x*y", "1-x^8"]) {
    const { spans, denominator } = cut(source);
    let pos = -4n * BigInt(denominator);
    for (const span of spans) {
      expect(BigInt(span.from)).toBe(pos);
      expect(BigInt(span.to)).toBeGreaterThan(pos);
      pos = BigInt(span.to);
    }
    expect(pos).toBe(4n * BigInt(denominator));
  }
});
it("GC-41/42 recomputes sign evidence for the selected equation, point and orientation", () => {
  const raw = archiveSigns(line);
  expect(replaySigns(raw, line)).toEqual(cut(line.source));
  for (const edit of [{ dx: -1 }, { x: 1 }, { min: -3 }, { source: "1-x^2-y^2" }])
    expect(() => replaySigns(raw, { ...line, ...edit })).toThrow();
  expect(() => replaySigns(raw.replace('"positive"', '"negative"'), line)).toThrow();
  expect(() => replaySigns(raw + " ".repeat(65537), line)).toThrow();
});
