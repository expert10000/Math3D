import { describe, expect, it } from "vitest";
import { parseMathematicalExpression, solveMathematicalRoot, type MathematicalRootSettings, type MathematicalRootControl,
  type MathematicalRootRequest, type MathematicalRootResult, makeExactInteger, multiplyExact, subtractExact, compareExact } from "@math3d/core";
const ast = (source: string, ids = ["x"]) => {
  const p = parseMathematicalExpression(source, ids.map(id => ({ id, name: id })));
  if (!p.ok) throw Error(p.diagnostic.message);
  return p.ast;
};
const solve = (source: string, settings: MathematicalRootSettings, control?: MathematicalRootControl,
  extra: Partial<MathematicalRootRequest> = {}) => solveMathematicalRoot({ expression: extra.expression ?? ast(source), variableId: "x", settings, ...extra }, control);
const root = (result: MathematicalRootResult) => {
  expect(result.status).toBe("converged"); expect(result.root).not.toBeNull();
  expect(Math.abs(result.root!.fx)).toBeLessThanOrEqual(1e-10);
  expect(result.root!.x).toBeCloseTo(Math.sqrt(2), 9);
};
describe("MK-C02 native scalar roots", () => {
  it.each([
    { method: "bisection", bracket: [0, 3] },
    { method: "newton", x0: 3 },
    { method: "secant", x0: 1, x1: 3 },
    { method: "hybrid", bracket: [0, 3] },
  ] as const)("converges to sqrt(2) via $method", settings => root(solve("x^2-2", settings)));
  it("uses the native symbolic differentiator for exact polynomial Newton", () => {
    const r = solve("x^2-2", { method: "newton", x0: 3 });
    expect(r.derivativeSource).toBe("symbolic");
    expect(r.trace[1]).toMatchObject({ method: "newton", derivative: 6, derivativeSource: "symbolic" });
    root(r);
  });
  it("preserves strictly sign-changing nested brackets and records applied methods", () => {
    for (const method of ["bisection", "hybrid"] as const) {
      const r = solve("x^2-2", { method, bracket: [0, 3] }); root(r);
      let lo = 0, hi = 3;
      for (const step of r.trace) if (step.bracket) {
        const { left, right } = step.bracket;
        expect(left.x).toBeGreaterThanOrEqual(lo); expect(right.x).toBeLessThanOrEqual(hi);
        expect(left.fx < 0).not.toBe(right.fx < 0); expect(left.x).toBeLessThan(right.x);
        lo = left.x; hi = right.x;
      }
    }
  });
  it("uses finite differences if B03 cannot establish an unconditional derivative", () => {
    const r = solve("abs(x)-2", { method: "newton", x0: 3 });
    expect(r.derivativeSource).toBe("finite-difference");
    expect(r.status).toBe("converged"); expect(r.root!.x).toBeCloseTo(2, 9);
  });
  it("rejects no-sign-change and malformed brackets, including open domain endpoints", () => {
    expect(solve("x^2+1", { method: "bisection", bracket: [-1, 1] })).toMatchObject({ status: "failed", reason: "no-sign-change", root: null });
    expect(solve("x", { method: "hybrid", bracket: [1, -1] })).toMatchObject({ status: "failed", reason: "invalid-bracket" });
    expect(solve("x", { method: "bisection", bracket: [0, 1], domain: { min: 0, max: 1, includeMin: false, includeMax: true } })).toMatchObject({ status: "failed", reason: "invalid-bracket" });
  });
  it("accepts an endpoint residual and does not invent iterations", () => {
    expect(solve("x-1", { method: "bisection", bracket: [1, 2] })).toMatchObject({ status: "converged", root: { x: 1, fx: 0 }, iterations: 0 });
  });
  it("does not label a sign change across a discontinuity a converged root", () => {
    const pole = solve("1/x", { method: "bisection", bracket: [-1, 1] });
    expect(pole).toMatchObject({ status: "failed", reason: "invalid-sample", root: null });
    const displaced = solve("1/(x-0.1234567)", { method: "bisection", bracket: [0, 1] });
    expect(displaced).toMatchObject({ status: "bracketed", root: null, bracket: { evidence: "sampled-sign-change" } });
    expect(displaced.candidate).not.toBeNull(); expect(displaced.certifiedBracket).toBeNull();
  });
  it("distinguishes interval-width evidence without residual convergence", () => {
    const r = solve("x^2-2", { method: "bisection", bracket: [1, 2], absoluteXTolerance: .01, residualTolerance: 1e-16 });
    expect(r).toMatchObject({ status: "bracketed", reason: "interval-tolerance", root: null });
    expect(r.bracket!.right.x - r.bracket!.left.x).toBeLessThanOrEqual(.01);
    expect(r.certifiedBracket).toMatchObject({ evidence: "exact-polynomial-sign-change" });
    const certificate = r.certifiedBracket!;
    for (const endpoint of [certificate.left, certificate.right])
      expect(compareExact(subtractExact(multiplyExact(endpoint.x, endpoint.x), makeExactInteger("2")), endpoint.fx)).toBe(0);
    expect(compareExact(certificate.left.fx, makeExactInteger("0"))).toBe(-1);
    expect(compareExact(certificate.right.fx, makeExactInteger("0"))).toBe(1);
  });
  it("classifies zero derivative, degeneracy and invalid samples", () => {
    expect(solve("x^2+1", { method: "newton", x0: 0 })).toMatchObject({ status: "failed", reason: "zero-derivative" });
    expect(solve("x^2+1", { method: "secant", x0: -1, x1: 1 })).toMatchObject({ status: "failed", reason: "degenerate-secant" });
    expect(solve("sqrt(x)", { method: "newton", x0: -1 })).toMatchObject({ status: "failed", reason: "invalid-sample" });
    expect(solve("exp(x)", { method: "newton", x0: 1000 })).toMatchObject({ status: "failed", reason: "invalid-sample" });
    expect(solve("x-10000000000000000+1", { method: "newton", x0: 1e16 })).toMatchObject({ status: "failed", reason: "stagnation", root: null });
  });
  it("handles huge intervals without overflow in midpoint or sign tests", () => {
    expect(solve("x", { method: "bisection", bracket: [-1e300, 1e300] })).toMatchObject({ status: "converged", root: { x: 0, fx: 0 } });
  });
  it("labels iteration, evaluation, operation, and deadline limits", () => {
    expect(solve("x^2-2", { method: "bisection", bracket: [0, 3], maxIterations: 1 })).toMatchObject({ status: "limit", reason: "iteration-budget", iterations: 1, root: null });
    expect(solve("x^2-2", { method: "bisection", bracket: [0, 3], maxEvaluations: 2 })).toMatchObject({ status: "limit", reason: "evaluation-budget", evaluations: 2 });
    expect(solve("x^2-2", { method: "bisection", bracket: [0, 3], maxOperations: 1 })).toMatchObject({ status: "limit", root: null });
    expect(solve("x^2-2", { method: "bisection", bracket: [0, 3] }, { deadlineMs: Date.now() - 1 })).toMatchObject({ status: "limit", reason: "deadline", evaluations: 0 });
  });
  it("cooperatively cancels with a bounded trace prefix", () => {
    const abort = new AbortController(); abort.abort();
    expect(solve("x^2-2", { method: "newton", x0: 3 }, { signal: abort.signal })).toMatchObject({ status: "cancelled", evaluations: 0 });
    let count = 0;
    const r = solve("x^2-2", { method: "bisection", bracket: [0, 3] }, { shouldCancel: () => ++count > 9 });
    expect(r.status).toBe("cancelled"); expect(r.evaluations).toBeGreaterThan(0); expect(r.root).toBeNull();
  });
  it("preserves parameter binding and assumption constraints", () => {
    root(solve("x^2-a", { method: "newton", x0: 3 }, undefined, { expression: ast("x^2-a", ["x", "a"]), bindings: { a: 2 } }));
    expect(solve("x^2-2", { method: "bisection", bracket: [-1, 2] }, undefined, { assumptions: [{ kind: "comparison", symbolId: "x", relation: "gt", value: makeExactInteger("0") }] })).toMatchObject({ status: "failed", reason: "invalid-sample" });
  });
  it("does not call accessors, use unknown bindings or return invalid budget as convergence", () => {
    let calls = 0;
    const r = solve("x-a", { method: "newton", x0: 3 }, undefined, { expression: ast("x-a", ["x", "a"]), bindings: { get a() { calls++; return 2; } } });
    expect(r.status).toBe("failed"); expect(calls).toBe(0);
    expect(solve("x", { method: "newton", x0: 0, maxIterations: 0 })).toMatchObject({ status: "failed", reason: "invalid-budget" });
  });
  it("returns repeatable immutable result data", () => {
    const settings = { method: "hybrid", bracket: [0, 3] } as const;
    const r = solve("x^2-2", settings);
    expect(r).toEqual(solve("x^2-2", settings)); expect(Object.isFrozen(r)).toBe(true);
    expect(r.policy).toMatchObject({ residualTolerance: 1e-10, maxIterations: 80 });
    expect(Object.isFrozen(r.trace)).toBe(true); expect(Object.isFrozen(r.trace[0])).toBe(true);
    expect(JSON.stringify(r)).not.toContain("Infinity");
  });
});
