import { describe, expect, it } from "vitest";
import { createMathematicalAssumptions as context, checkMathematicalPredicate as check,
  rewriteMathematicalWithAssumptions as rewrite } from "../../../packages/core/src/mathematicalAssumptions";
import { makeExactInteger as I, makeExactRational as Q, type MathematicalExactValue } from "../../../packages/core/src/mathematicalExactArithmetic";
import type { MathematicalNode } from "../../../packages/core/src/mathematicalAst";
import type { MathematicalDomain } from "../../../packages/core/src/mathematicalTypes";
import type { MathematicalRelation } from "../../../packages/core/src/mathematicalAssumptions";
const x = { kind: "symbol", id: "x" } as const;
const y = { kind: "symbol", id: "y" } as const;
const ast = (root: MathematicalNode = x) => ({ schemaVersion: 1, symbols: [{ id: "x", name: "x" }], root });
const domain = (d: MathematicalDomain, symbolId = "x") => ({ kind: "domain", symbolId, domain: d });
const p = (relation: MathematicalRelation, value: MathematicalExactValue = I("0"), symbolId = "x") =>
  ({ kind: "comparison", symbolId, relation, value });
const power = (base: MathematicalNode, exponent: string): MathematicalNode => ({ kind: "power", base, exponent: I(exponent) });
const sqrt = ast({ kind: "call", name: "sqrt", args: [power(x, "2")] });
const minusOne = (n: MathematicalNode): MathematicalNode => ({ kind: "add", args: [n, I("-1")] });
const fraction = ast({ kind: "divide", numerator: minusOne(power(x, "2")), denominator: minusOne(x) });

describe("MK-A05 scoped mathematical assumptions", () => {
  it("does not default untyped symbols to real or nonzero", () => {
    const c = context(ast());
    for (const d of ["integer", "rational", "real", "complex"] as const) expect(check(c, domain(d))).toBe("unknown");
    for (const r of ["eq", "neq", "lt", "le", "gt", "ge"] as const) expect(check(c, p(r))).toBe("unknown");
  });
  it("implements membership inclusions without claiming converse or disjointness", () => {
    const c = context(ast(), [domain("integer"), domain("complex")]);
    for (const d of ["integer", "rational", "real", "complex"] as const) expect(check(c, domain(d))).toBe("true");
    const z = context(ast(), [domain("complex")]);
    expect(check(z, domain("real"))).toBe("unknown");
    expect(check(z, p("gt"))).toBe("unknown");
  });
  it("supports strict positivity and zero exclusion", () => {
    const c = context(ast(), [p("gt")]);
    expect(check(c, domain("real"))).toBe("true");
    expect(check(c, p("ge"))).toBe("true");
    expect(check(c, p("neq"))).toBe("true");
    expect(check(c, p("eq"))).toBe("false");
    expect(check(c, p("lt"))).toBe("false");
  });
  it("does not infer real from nonzero alone", () => {
    const c = context(ast(), [p("neq")]);
    expect(check(c, p("neq"))).toBe("true");
    expect(check(c, domain("real"))).toBe("unknown");
    expect(check(c, p("gt"))).toBe("unknown");
  });
  it("handles a closed/open exact rational interval", () => {
    const c = context(ast(), [p("ge", Q("1","3")), p("lt", Q("2","3"))]);
    expect(check(c, p("gt"))).toBe("true");
    expect(check(c, p("lt", Q("2","3")))).toBe("true");
    expect(check(c, p("eq", Q("1","3")))).toBe("unknown");
    expect(check(c, p("ge", Q("2","3")))).toBe("false");
    expect(check(c, p("lt", Q("1","2")))).toBe("unknown");
  });
  it("combines a weak bound with a point exclusion", () => {
    const c = context(ast(), [p("ge"), p("neq")]);
    expect(check(c, p("gt"))).toBe("true");
    expect(check(c, p("le"))).toBe("false");
  });
  it("uses exact bounds beyond JS safe integer precision", () => {
    const c = context(ast(), [p("gt", I("9007199254740992"))]);
    expect(check(c, p("eq", I("9007199254740992")))).toBe("false");
    expect(check(c, p("eq", I("9007199254740993")))).toBe("unknown");
  });
  it("infers exact rational membership and equality", () => {
    const c = context(ast(), [p("eq", Q("1","2"))]);
    expect(check(c, domain("rational"))).toBe("true");
    expect(check(c, domain("integer"))).toBe("false");
    expect(check(c, p("neq", Q("1","2")))).toBe("false");
    expect(check(c, p("eq", Q("1","2")))).toBe("true");
  });
  it.each([
    [p("gt"), p("lt")],
    [p("ge"), p("lt")],
    [p("eq"), p("neq")],
    [p("ge", I("2")), p("le", I("1"))],
    [p("ge"), p("le"), p("neq")],
    [domain("integer"), p("eq", Q("1","2"))],
    [domain("integer"), p("gt", I("0")), p("lt", I("1"))],
    [domain("integer"), p("gt", I("-2")), p("lt", I("-1"))],
    [domain("integer"), p("ge", I("0")), p("le", I("1")), p("neq", I("0")), p("neq", I("1"))],
  ])("rejects contradictory supported constraints %#", (...items) => {
    expect(() => context(ast(), items)).toThrow(/Contradictory/);
    expect(() => context(ast(), [...items].reverse())).toThrow(/Contradictory/);
  });
  it("does not reject valid negative integer intervals or duplicate exclusions", () => {
    expect(() => context(ast(), [domain("integer"), p("gt", Q("-5","2")), p("lt", Q("-3","2"))])).not.toThrow();
    expect(() => context(ast(), [domain("integer"), p("ge"), p("le", I("1")), p("neq"), p("neq")])).not.toThrow();
  });
  it("proves integers cannot equal a nonintegral rational", () => {
    expect(check(context(ast(), [domain("integer")]), p("eq", Q("1","2")))).toBe("false");
  });
  it("detaches and freezes validated context and predicate literals", () => {
    const raw = [{ kind: "comparison", symbolId: "x", relation: "gt", value: { kind: "integer", value: "0" } }];
    const c = context(ast(), raw);
    raw[0].value.value = "100";
    expect(check(c, p("gt"))).toBe("true");
    expect(Object.isFrozen(c)).toBe(true);
    expect(Object.isFrozen(c.symbols)).toBe(true);
    expect(Object.isFrozen(c.assumptions)).toBe(true);
    expect(Object.isFrozen(c.assumptions[0])).toBe(true);
    expect(Object.isFrozen((c.assumptions[0] as { value: unknown }).value)).toBe(true);
  });
  it("rejects unknown symbols, malformed records, approximations and policy", () => {
    expect(() => context(ast(), [domain("real", "y")])).toThrow();
    expect(() => context(ast(), [{ ...domain("real"), extra: true }])).toThrow();
    expect(() => context(ast(), [{ ...p("gt"), value: { kind: "decimal", value: "0.5" } }])).toThrow();
    expect(() => context(ast(), Array(129).fill(domain("real")))).toThrow();
    expect(() => context(ast(), [{ get kind() { throw new Error("getter executed"); } }])).toThrow(/plain assumption data/);
    expect(() => check({ ...context(ast()) }, p("eq"))).toThrow(/validate the context/);
    expect(() => check(context(ast()), p("eq", I("0"), "y"))).toThrow();
  });
  it("keeps facts separate between symbols", () => {
    const c = context({ ...ast(y), symbols: [{id:"x",name:"x"},{id:"y",name:"y"}] }, [p("gt")]);
    expect(check(c, p("gt"))).toBe("true");
    expect(check(c, p("gt", I("0"), "y"))).toBe("unknown");
  });
});
describe("MK-A05 domain-preserving root rules", () => {
  it("returns abs(x) for real x, without assuming positivity", () => {
    const r = rewrite(sqrt, context(sqrt, [domain("real")]));
    expect(r.status).toBe("value");
    expect(r.expression.root).toEqual({ kind: "call", name: "abs", args: [x] });
    expect(r.conditions).toEqual([{ predicate: domain("real"), role: "required-assumption", truth: "true" }]);
  });
  it("returns x only when nonnegativity follows", () => {
    for (const a of [[p("ge")], [p("gt")], [p("eq")], [p("ge", I("1"))]]) {
      const r = rewrite(sqrt, context(sqrt, a));
      expect(r.expression.root).toEqual(x);
      expect(r.conditions.map(c => c.truth)).toEqual(["true", "true"]);
    }
    expect(rewrite(sqrt, context(sqrt, [p("lt")])).expression.root).toEqual({ kind: "call", name: "abs", args: [x] });
  });
  it("leaves untyped and principal complex square roots unchanged", () => {
    for (const c of [context(sqrt), context(sqrt, [domain("complex")], "principal")]) {
      const r = rewrite(sqrt, c);
      expect(r.status).toBe("unchanged");
      expect(r.expression.root).toEqual(sqrt.root);
      expect(r.context.branchPolicy).toBe(c.branchPolicy);
    }
  });
  it("cancels difference of squares but retains x != 1", () => {
    const r = rewrite(fraction, context(fraction, [domain("real")]));
    expect(r.status).toBe("conditional");
    expect(r.expression.root).toEqual({kind:"add", args:[x,I("1")]});
    expect(r.conditions).toContainEqual({ predicate: p("neq", I("1")), role:"source-domain", truth:"unknown" });
    expect(r.source.root).toEqual(fraction.root);
    expect(Object.isFrozen(r.conditions)).toBe(true);
  });
  it("retains the domain restriction even when the context proves it", () => {
    const r = rewrite(fraction, context(fraction, [p("gt", I("1"))]));
    expect(r.status).toBe("value");
    expect(r.conditions).toContainEqual({predicate:p("neq", I("1")), role:"source-domain", truth:"true"});
  });
  it("does not substitute x+1 at the excluded point x=1", () => {
    const r = rewrite(fraction, context(fraction, [p("eq", I("1"))]));
    expect(r.status).toBe("undefined");
    expect(r.expression.root).toEqual(fraction.root);
  });
  it("requires scalar membership when no domain has been given", () => {
    const r = rewrite(fraction, context(fraction));
    expect(r.status).toBe("conditional");
    expect(r.conditions).toContainEqual({predicate:domain("complex"),role:"required-assumption",truth:"unknown"});
  });
  it.each([{kind:"divide",numerator:x,denominator:x} as const, power(x,"0")])("preserves x != 0 for %j", root => {
    const a = ast(root);
    expect(rewrite(a, context(a,[domain("complex")])).status).toBe("conditional");
    expect(rewrite(a, context(a,[p("eq")])).status).toBe("undefined");
    const r = rewrite(a, context(a,[domain("complex"),p("neq")]));
    expect(r.status).toBe("value");
    expect(r.expression.root).toEqual(I("1"));
    expect(r.conditions).toContainEqual({predicate:p("neq"),role:"source-domain",truth:"true"});
  });
  it("does not treat a similar nonidentity as a cancellation", () => {
    const a = ast({kind:"divide",numerator:minusOne(power(x,"3")),denominator:minusOne(x)});
    expect(rewrite(a, context(a,[domain("real")])).status).toBe("unchanged");
  });
  it("does not blindly rewrite complex logarithm or noninteger power identities", () => {
    const a = ast({kind:"call",name:"ln",args:[power(x,"2")]});
    const b = ast({kind:"power",base:power(x,"2"),exponent:Q("1","2")});
    for (const expr of [a,b]) expect(rewrite(expr,context(expr,[domain("complex")],"principal")).status).toBe("unchanged");
  });
  it("rejects reuse against a different symbol table", () => {
    expect(() => rewrite({...sqrt, symbols:[{id:"x",name:"different"}]},context(sqrt,[domain("real")]))).toThrow(/different symbol table/);
  });
});
