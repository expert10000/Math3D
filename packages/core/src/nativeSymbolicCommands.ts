import { simplifyMathematicalExpression } from "./mathematicalSimplification";
import { lowerLanguage } from "./languageLowering";
import { factorMathematicalPolynomial, integrateMathematicalPolynomial } from "./mathematicalAlgebra";
import {
  makeExactRational,
  makeExactInteger,
  addExact,
  multiplyExact,
  subtractExact,
  powerExact,
  type MathematicalExactValue,
} from "./mathematicalExactArithmetic";
import { mathematicalPolynomialFromAst, mathematicalPolynomialToAst } from "./mathematicalPolynomial";
import { validateMathematicalAst, type MathematicalAst, type MathematicalNode } from "./mathematicalAst";
import { createMathematicalAssumptions } from "./mathematicalAssumptions";
import { differentiateMathematicalExpression } from "./mathematicalDifferentiation";
import { parseMathematicalExpression } from "./mathematicalParser";
import { evaluateMathematicalNumericExpression } from "./mathematicalNumericEvaluator";
import { formula, items } from "./nativePlotSyntax";

export type NativeSymbolicValue = {
  kind: "Symbolic";
  source: string;
  head: string;
  input: string;
  expression: MathematicalAst;
  display: string;
  order: number;
  assumption?: "x>0" | "x>=0";
  rules: readonly string[];
  work: number;
};
export function print(node: MathematicalNode, outer = 0): string {
  const wrap = (s: string, p: number) => (outer > p ? "(" + s + ")" : s);
  switch (node.kind) {
    case "integer":
      return node.value.startsWith("-") ? wrap(node.value, 2) : node.value;
    case "rational":
      return node.denominator === "1"
        ? wrap(node.numerator, 2)
        : wrap(node.numerator + "/" + node.denominator, 2);
    case "symbol":
      return node.id;
    case "constant":
      return node.name === "pi" ? "Pi" : node.name.toUpperCase();
    case "negate":
      return wrap("-" + print(node.operand, 2), 2);
    case "divide":
      return wrap(print(node.numerator, 2) + "/" + print(node.denominator, 3), 2);
    case "power":
      return wrap(print(node.base, 4) + "^" + print(node.exponent, 3), 3);
    case "add":
      return wrap(
        node.args
          .map((n) => print(n, 1))
          .join("+")
          .replaceAll("+-", "-"),
        1,
      );
    case "multiply":
      return wrap(node.args.map((n) => print(n, 2)).join("*"), 2);
    case "call":
      return (
        (node.name === "ln" ? "Log" : node.name[0].toUpperCase() + node.name.slice(1)) +
        "[" +
        node.args.map((n) => print(n)).join(",") +
        "]"
      );
    default:
      throw Error("Expected an exact scalar expression.");
  }
}

export function probeSymbolic(value: NativeSymbolicValue, x: number) {
  if ((value.assumption === "x>0" && x <= 0) || (value.assumption === "x>=0" && x < 0))
    throw Error("Outside the assumed domain.");
  if (!Number.isFinite(x)) throw Error("Use a finite real point.");
  const answer = evaluateMathematicalNumericExpression(value.expression, { x }).value;
  if (typeof answer !== "number" || !Number.isFinite(answer)) throw Error("Outside the real domain.");
  return answer;
}

export function exactCommandValue(source: string, head = "Expression", allowX = false): NativeSymbolicValue {
  const values = lowerLanguage(source);
  const v = values[0];
  if (
    values.length !== 1 ||
    v.kind !== "math" ||
    v.shape.length ||
    v.approximate ||
    v.ast.symbols.some((s) => !allowX || s.id !== "x")
  )
    throw Error("Expected an exact scalar" + (allowX ? " in x." : " constant."));
  return {
    kind: "Symbolic",
    source,
    head,
    input: source,
    expression: v.ast,
    display: print(v.ast.root),
    order: 0,
    rules: ["exact arithmetic", "reduce rational coefficients"],
    work: v.map.length,
  };
}
export function runSymbolicCommand(source: string): NativeSymbolicValue {
  if (typeof source !== "string" || source.length > 1024) throw Error("Use at most 1024 characters.");
  const [head = "", ...rest] = source.match(/[A-Za-z][A-Za-z0-9]*|\d+|[^\s]/g) ?? [];
  if (rest.length > 255) throw Error("Command exceeds 256 tokens.");
  if (head === "Rational") return exactCommandValue(source, head);
  const args = items(
    rest,
    "[",
    head === "Simplify" ? undefined : head === "Expand" || head === "Factor" ? 1 : 2,
  );
  if (args.length > 2) throw Error("LANG002 Expected at most two arguments.");
  const [body, binder] = args;
  if (body.includes(".")) throw Error("Use exact integers or fractions.");
  const input = formula(body, ["x"], ["x"]).replaceAll("log(", "ln(");
  const parsed = parseMathematicalExpression(input, [{ id: "x", name: "x" }]);
  if (!parsed.ok) throw Error(parsed.diagnostic.message);
  const ast = parsed.ast;
  function value(expression: MathematicalAst, work: number, rules: string[], order = 0): NativeSymbolicValue {
    return {
      kind: "Symbolic",
      source,
      head,
      input,
      expression,
      display: print(expression.root),
      work,
      rules,
      order,
    };
  }
  if (head === "Simplify") {
    const assumption = binder?.join("");
    if (assumption !== undefined && assumption !== "x>0" && assumption !== "x>=0")
      throw Error("Only x>0 and x>=0 are supported.");
    const context = createMathematicalAssumptions(ast, [
      { kind: "domain", symbolId: "x", domain: "real" },
      ...(assumption
        ? [
            {
              kind: "comparison",
              symbolId: "x",
              relation: assumption === "x>0" ? "gt" : "ge",
              value: makeExactInteger("0"),
            },
          ]
        : []),
    ]);
    const simplified = simplifyMathematicalExpression(ast, { context, budget: { maxWork: 8192 } });
    if (simplified.status !== "fixed-point" || simplified.definedness.status === "undefined")
      throw Error("Simplify · " + simplified.definedness.status + " · " + simplified.status);
    const v = value(simplified.expression, simplified.work, [
      "real x",
      ...simplified.steps.map((s) => s.ruleId),
    ]);
    if (assumption) v.assumption = assumption;
    return v;
  }
  if (head === "Expand" || head === "Factor" || head === "Integrate") {
    const converted = mathematicalPolynomialFromAst(ast, "x", "Q");
    if (!converted.polynomial) throw Error(converted.message);
    if (head === "Factor") {
      const factored = factorMathematicalPolynomial(converted.polynomial);
      if (factored.status !== "complete")
        throw Error("Factor · " + factored.status + " · " + factored.message);
      const parts: MathematicalNode[] = [];
      const { unit } = factored;
      if (!factored.factors.length || unit.kind !== "integer" || unit.value !== "1") parts.push(unit);
      for (const { polynomial, multiplicity } of factored.factors) {
        const base = mathematicalPolynomialToAst(polynomial).root;
        parts.push(
          multiplicity === 1
            ? base
            : { kind: "power", base, exponent: makeExactInteger(String(multiplicity)) },
        );
      }
      const root = parts.length === 1 ? parts[0] : { kind: "multiply" as const, args: parts };
      return value(validateMathematicalAst({ ...ast, root }), converted.work + factored.usage.work, [
        "factor over Q",
        "retain unit and multiplicities",
      ]);
    }
    if (head === "Integrate") {
      const integral = integrateMathematicalPolynomial(converted.polynomial);
      if (!integral.primitive) throw Error(integral.message ?? "Integration limit reached.");
      const work = integral.usage.work + converted.work;
      const primitive = integral.primitive;
      if (binder.length === 1 && binder[0] === "x")
        return value(mathematicalPolynomialToAst(primitive), work, [
          "polynomial primitive",
          "zero integration constant",
        ]);
      const [variable, a, b] = items(binder, "{", 3);
      if (variable.length !== 1 || variable[0] !== "x") throw Error("Expected {x,a,b}.");
      function endpoint(tokens: string[]) {
        const m = /^([+-]?\d+)(?:\/(\d+))?$/.exec(tokens.join(""));
        if (!m || tokens.some((t, i) => i > 0 && /^\d/.test(t) && /^\d/.test(tokens[i - 1])))
          throw Error("Expected an integer or rational endpoint.");
        const x = makeExactRational(m[1].replace(/^\+/, ""), m[2] ?? "1");
        return primitive.terms.reduce<MathematicalExactValue>(
          (sum, t) =>
            addExact(sum, multiplyExact(t.coefficient, powerExact(x, makeExactInteger(String(t.exponent))))),
          makeExactInteger("0"),
        );
      }
      const root = subtractExact(endpoint(b), endpoint(a));
      return value({ ...ast, root }, work, ["polynomial primitive", "upper minus lower"]);
    }
    return value(mathematicalPolynomialToAst(converted.polynomial), converted.work, [
      "collect rational coefficients",
    ]);
  }
  if (head !== "D") throw Error("Expected a supported symbolic head.");
  const match = /^(?:x|\{x,([1-4])\})$/.exec(binder.join(""));
  if (!match) throw Error("Use x or {x,n} with order 1 to 4.");
  const order = Number(match[1] ?? 1);
  const context = createMathematicalAssumptions(ast, [{ kind: "domain", symbolId: "x", domain: "real" }]);
  const result = differentiateMathematicalExpression(ast, "x", {
    context,
    order,
    maxWork: 8192,
    maxTraceChars: 65536,
  });
  if (!result.derivative || result.status !== "value")
    throw Error("D · " + result.status + ". Use a smooth expression on the real line.");
  return value(result.derivative, result.work, [...new Set(result.rules.map((r) => r.ruleId))], order);
}
