import { describe, expect, it } from "vitest";
import { parseGraph2DExpression, sampleGraph2DExplicit } from "@math3d/core";

const sample = (source: string, overrides = {}) => {
  const parsed = parseGraph2DExpression(source, ["x", "a"]);
  if (!parsed.ok) throw new Error(parsed.diagnostics[0]?.message);
  return sampleGraph2DExplicit({
    ast: parsed.ast, variables: { a: 0.137 },
    domain: { min: -2, max: 2, includeMin: true, includeMax: true },
    viewport: { xMin: -2, xMax: 2, yMin: -1e9, yMax: 1e9, aspect: "equal" },
    width: 720, height: 480, policy: { maxSamples: 1024, maxDepth: 1, tolerancePx: 1 },
    ...overrides,
  });
};

describe("Explicit sampling across unresolved intervals", () => {
  it.each([
    ["1/(x-a)", 0.137],
    ["1/(x-a)^2", 0.137],
    ["(x-a)/(x-a)", 0.137],
    ["tan(x)", -Math.PI / 2],
    ["tan(x)", Math.PI / 2],
    ["sec(a-2*x)", (0.137 - Math.PI / 2) / 2],
    ["cot(2*x-a)", 0.137 / 2],
  ] as const)("breaks %s near %f even when the pixel test misses it", (source, pole) => {
    const result = sample(source);
    expect(result.segments.some(s => s.points.at(-1)!.x < pole)).toBe(true);
    expect(result.segments.some(s => s.points[0]!.x > pole)).toBe(true);
    expect(result.segments.every(s => s.points.at(-1)!.x < pole || s.points[0]!.x > pole)).toBe(true);
    expect(result.diagnostics.some(d => d.code === "suspected-jump")).toBe(true);
    expect(result.unresolvedIntervals?.some(i => i.min <= pole && pole <= i.max && i.reason === "discontinuity")).toBe(true);
  });

  it("preserves an off-grid absolute value vertex without breaking its trace", () => {
    const result = sample("abs(x-a)");
    expect(result.segments).toHaveLength(1);
    expect(result.segments[0]!.points).toContainEqual({ x: 0.137, y: 0 });
    expect(result.converged).toBe(true);
  });

  it("rejects a flat alias when every seed, midpoint and quarter period coincides", () => {
    const result = sample("sin(120*pi*x)");
    expect(result.converged).toBe(false);
    expect(result.segments).toHaveLength(0);
    expect(result.unresolvedIntervals).toEqual([{ min: -2, max: 2, reason: "refinement-limit" }]);
    expect(result.diagnostics.some(d => d.code === "depth-limit")).toBe(true);
    const resolved = sample("sin(120*pi*x)", {
      policy: { maxSamples: 8000, maxDepth: 10, tolerancePx: 1 },
    });
    expect(resolved.converged).toBe(true);
    expect(resolved.segments).toHaveLength(1);
    expect(resolved.segments[0]!.points.some(p => p.y > 0.99)).toBe(true);
  });

  it("leaves untested intervals empty at the sample cap and at the deadline", () => {
    const limited = sample("sin(120*pi*x)", { policy: { maxSamples: 32, maxDepth: 12, tolerancePx: 1 } });
    expect(limited.samplesEvaluated).toBe(32);
    expect(limited.unresolvedIntervals?.at(-1)?.max).toBe(2);
    expect(limited.segments.at(-1)?.points.at(-1)?.x).toBeLessThanOrEqual(limited.unresolvedIntervals![0]!.min);
    const expired = sample("tan(x)", { deadlineMs: 0 });
    expect(expired.samplesEvaluated).toBe(0);
    expect(expired.unresolvedIntervals).toEqual([{ min: -2, max: 2, reason: "work-limit" }]);
  });
});
