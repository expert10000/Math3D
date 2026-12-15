import { describe, expect, it } from "vitest";
import { parseMathematicalExpression, compileMathematicalNumericExpression as compile,
  evaluateMathematicalNumericExpression as evaluate, clearMathematicalNumericPlanCache,
  MATHEMATICAL_NUMERIC_LIMITS, makeExactRational, makeExactInteger, type MathematicalNumericValue } from "@math3d/core";

const ast = (source: string, ids: string[] = []) => {
  const r = parseMathematicalExpression(source, ids.map(id => ({ id, name: id })));
  if (!r.ok) throw Error(r.diagnostic.message);
  return r.ast;
};
const value = (source: string, bindings: Record<string, MathematicalNumericValue> = {}, domain: "real" | "complex" = "real") => {
  const r = evaluate(ast(source, Object.keys(bindings)), bindings, { domain });
  if (r.status !== "value") throw Error(r.message);
  return r.value;
};
describe("MK-C01 portable numerical evaluation", () => {
  it("reports approximate binary64 precision rather than exact arithmetic", () => {
    const r = evaluate(ast("sin(pi/2)"));
    expect(r).toMatchObject({ status: "value", value: 1, exact: false, precision: "binary64" });
    expect(value("rational(1,3)")).toBeCloseTo(1 / 3, 15);
    expect(value("9007199254740993")).toBe(9007199254740992);
  });
  it.each([
    ["sin(x)", Math.sin], ["cos(x)", Math.cos], ["tan(x)", Math.tan], ["asin(x)", Math.asin],
    ["acos(x)", Math.acos], ["atan(x)", Math.atan], ["sinh(x)", Math.sinh], ["cosh(x)", Math.cosh],
    ["tanh(x)", Math.tanh], ["sqrt(x)", Math.sqrt], ["abs(x)", Math.abs], ["exp(x)", Math.exp],
    ["ln(x)", Math.log], ["log10(x)", Math.log10], ["log2(x)", Math.log2],
  ] as const)("evaluates supported real %s", (source, fn) => {
    const plan = compile(ast(source, ["x"]));
    for (const x of [.125, .5, .875, 1]) expect(plan.evaluate({ x })).toMatchObject({ status: "value", value: fn(x) });
  });
  it("observes precedence, free-symbol IDs, n-ary operations and unused declarations", () => {
    const plan = compile(ast("-x^2+2*y/3+5", ["x", "y", "unused"]));
    expect(plan.symbolIds).toEqual(["x", "y"]);
    expect(plan.evaluate({ x: 2, y: 3 })).toMatchObject({ status: "value", value: 3 });
    expect(plan.evaluate({ x: 2 })).toMatchObject({ status: "invalid", code: "missing-binding", value: null });
    expect(value("(-2)^3")).toBe(-8); expect(value("2^-2")).toBe(.25);
  });
  it.each([
    ["1/x", { x: 0 }, "singularity"], ["sqrt(x)", { x: -1 }, "domain"],
    ["ln(x)", { x: 0 }, "singularity"], ["log10(x)", { x: -1 }, "domain"],
    ["asin(x)", { x: 2 }, "domain"], ["(-2)^0.5", {}, "domain"],
    ["0^0", {}, "singularity"], ["0^-1", {}, "singularity"],
    ["tan(pi/2)", {}, "singularity"], ["exp(1000)", {}, "non-finite"],
    ["0*exp(1000)", {}, "non-finite"], ["x", { x: Infinity }, "non-finite"],
    ["x", { x: NaN }, "non-finite"],
  ] as const)("marks %s invalid with explicit reason", (source, bindings, code) => {
    expect(evaluate(ast(source, Object.keys(bindings)), bindings)).toMatchObject({ status: "invalid", code, value: null });
  });
  it("does not silently approximate complex values in real mode", () => {
    expect(evaluate(ast("i"))).toMatchObject({ status: "unsupported", code: "unsupported" });
    expect(evaluate(ast("x", ["x"]), { x: { re: 1, im: 0 } })).toMatchObject({ status: "invalid", code: "invalid-input" });
  });
  it("uses principal complex square roots, logarithms and powers", () => {
    expect(value("sqrt(-4)", {}, "complex")).toEqual({ re: 0, im: 2 });
    expect(value("ln(-1)", {}, "complex")).toEqual({ re: 0, im: Math.PI });
    expect(value("(-2)^3", {}, "complex")).toEqual({ re: -8, im: 0 });
    const root = value("(-4)^0.5", {}, "complex") as { re: number; im: number };
    expect(root.re).toBeCloseTo(0, 14); expect(root.im).toBeCloseTo(2, 14);
    const lower = value("ln(z)", { z: { re: -1, im: -1e-8 } }, "complex") as { im: number };
    expect(lower.im).toBeLessThan(0);
    expect(value("ln(z)", { z: { re: -1, im: -0 } }, "complex")).toEqual({ re: 0, im: Math.PI });
  });
  it("evaluates complex arithmetic, transcendental values and extreme tan/tanh ratios", () => {
    expect(value("(1+i)*(1-i)", {}, "complex")).toEqual({ re: 2, im: 0 });
    expect(value("1/z", { z: { re: 1, im: 1 } }, "complex")).toEqual({ re: .5, im: -.5 });
    expect(value("abs(3+4*i)", {}, "complex")).toEqual({ re: 5, im: 0 });
    const e = value("exp(i*pi)", {}, "complex") as { re: number; im: number };
    expect(e.re).toBeCloseTo(-1, 15); expect(e.im).toBeCloseTo(0, 15);
    expect(value("tan(z)", { z: { re: 1, im: 1000 } }, "complex")).toEqual({ re: 0, im: 1 });
    const nearPole = value("tan(z)", { z: { re: Math.PI / 2, im: 1e-8 } }, "complex") as { re: number; im: number };
    expect(nearPole.im / 1e8).toBeCloseTo(1, 8);
    expect(value("tanh(z)", { z: { re: -1000, im: 1 } }, "complex")).toEqual({ re: -1, im: 0 });
    expect(evaluate(ast("ln(0)"), {}, { domain: "complex" })).toMatchObject({ status: "invalid", code: "singularity" });
    expect(evaluate(ast("asin(i)"), {}, { domain: "complex" })).toMatchObject({ status: "unsupported" });
  });
  it("rejects nonscalar nodes without attempting evaluation", () => {
    expect(evaluate(ast("x=2", ["x"]), { x: 2 })).toMatchObject({ status: "unsupported" });
    const list = { schemaVersion: 1, symbols: [], root: { kind: "list", args: [{ kind: "integer", value: "1" }] } };
    expect(evaluate(list)).toMatchObject({ status: "unsupported" });
  });
  it("reuses immutable plans by AST, domain and assumptions, and bounds the LRU", () => {
    clearMathematicalNumericPlanCache();
    const a = ast("x+1", ["x"]);
    const plan = compile(a);
    expect(compile(JSON.parse(JSON.stringify(a)))).toBe(plan);
    expect(compile(a, { domain: "complex" }).key).not.toBe(plan.key);
    const b = compile(a, { assumptions: [{ kind: "domain", symbolId: "x", domain: "integer" }] });
    expect(b.key).not.toBe(plan.key);
    expect(b.evaluate({ x: 1.5 })).toMatchObject({ status: "invalid", code: "assumption" });
    expect(b.evaluate({ x: 2 })).toMatchObject({ status: "value", value: 3 });
    expect(Object.isFrozen(plan)).toBe(true);
    for (let i = 0; i <= MATHEMATICAL_NUMERIC_LIMITS.maxCachedPlans; i++) compile(ast(String(i)));
    expect(compile(a)).not.toBe(plan);
  });
  it("checks assumptions against the exact represented binary64 binding", () => {
    const a = ast("x", ["x"]);
    const plan = compile(a, { assumptions: [{ kind: "comparison", symbolId: "x", relation: "gt", value: makeExactRational("1", "10") }] });
    // 0.1 in binary64 is slightly greater than the rational 1/10.
    expect(plan.evaluate({ x: .1 }).status).toBe("value");
    expect(plan.evaluate({ x: .09999999999999999 })).toMatchObject({ status: "invalid", code: "assumption" });
    const exact = compile(a, { assumptions: [{ kind: "comparison", symbolId: "x", relation: "eq", value: makeExactInteger("9007199254740993") }] });
    expect(exact.evaluate({ x: 9007199254740992 })).toMatchObject({ status: "invalid", code: "assumption" });
  });
  it("bounds admitted work and deadlines and never publishes partial scalar values", () => {
    const plan = compile(ast("x+2*sin(x)", ["x"]));
    expect(plan.evaluate({ x: 1 }, { maxOperations: plan.instructionCount - 1 })).toMatchObject({ status: "limit", value: null, operations: 0 });
    expect(plan.evaluate({ x: 1 }, { maxOperations: plan.instructionCount })).toMatchObject({ status: "value", operations: plan.instructionCount });
    expect(plan.evaluate({ x: 1 }, { deadlineMs: Date.now() - 1 })).toMatchObject({ status: "limit", value: null });
    expect(plan.evaluate({ x: 1 }, { maxOperations: Infinity })).toMatchObject({ status: "invalid", code: "invalid-input" });
  });
  it("rejects malformed or executable payloads and does not invoke binding accessors", () => {
    let calls = 0;
    const plan = compile(ast("x", ["x"]));
    expect(plan.evaluate({ get x() { calls++; return 2; } })).toMatchObject({ status: "invalid", code: "missing-binding" });
    expect(plan.evaluate({ x: 2 }, { get maxOperations() { calls++; return 100; } })).toMatchObject({ status: "invalid", code: "invalid-input" });
    expect(evaluate(ast("1"), {}, { get domain() { calls++; return "real" as const; } })).toMatchObject({ status: "invalid", code: "invalid-input" });
    expect(calls).toBe(0);
    expect(evaluate({ schemaVersion: 1, symbols: [], root: { kind: "call", name: "eval", args: [] } })).toMatchObject({ status: "invalid", code: "invalid-input" });
    const mutated = JSON.parse(JSON.stringify(ast("x+1", ["x"])));
    const detached = compile(mutated); mutated.root.args[1].value = "99";
    expect(detached.evaluate({ x: 1 })).toMatchObject({ status: "value", value: 2 });
  });
});
