import { LanguageError, type SyntaxNode } from "./languageParser";
import type { ScientificValue } from "./languageValues";
import { lowerLanguage } from "./languageLowering";
import { print } from "./nativeSymbolicCommands";
import { solveMathematicalPolynomial } from "./mathematicalAlgebra";
import {
  addExact,
  compareExact,
  makeExactInteger,
  multiplyExact,
  negateExact,
  type MathematicalExactValue as Q,
} from "./mathematicalExactArithmetic";
import type { MathematicalNode } from "./mathematicalAst";
import {
  mathematicalPolynomialFromAst,
  mathematicalPolynomialToAst,
  divideMathematicalPolynomials,
  gcdMathematicalPolynomials,
  type MathematicalPolynomial,
} from "./mathematicalPolynomial";

function polynomial(text: string) {
  const [v] = lowerLanguage(text, { symbols: [{ id: "x", name: "x" }] });
  if (v.kind !== "math" || v.approximate || v.shape.length) throw Error("Expected an exact polynomial");
  const p = mathematicalPolynomialFromAst(v.ast, "x", "Q");
  if (!p.polynomial) throw Error(p.message);
  return p.polynomial;
}
const zero = makeExactInteger("0"),
  one = makeExactInteger("1");
const square = (c: Q) => multiplyExact(c, c);
// For a quadratic root c+d, substitute in Q[d] with d² rational (possibly negative).
function verifies(p: MathematicalPolynomial, root: MathematicalNode) {
  function squared(t: MathematicalNode): Q {
    if (t.kind === "integer" || t.kind === "rational") return square(t);
    if (t.kind === "negate") return squared(t.operand);
    if (t.kind === "constant" && t.name === "i") return negateExact(one);
    if (t.kind === "multiply") return t.args.reduce<Q>((x, y) => multiplyExact(x, squared(y)), one);
    if (t.kind === "call" && t.name === "sqrt" && ["integer", "rational"].includes(t.args[0].kind))
      return t.args[0] as Q;
    throw Error("Unsupported radical");
  }
  const rational = root.kind === "integer" || root.kind === "rational";
  const center = rational ? root : root.kind === "add" ? root.args[0] : zero;
  const offset2 = rational ? zero : squared(root.kind === "add" ? root.args[1] : root);
  const coefficient = (k: number) => p.terms.find((t) => t.exponent === k)?.coefficient ?? zero;
  const a = coefficient(2),
    b = coefficient(1);
  const real = addExact(
    addExact(multiplyExact(a, addExact(square(center as Q), offset2)), multiplyExact(b, center)),
    coefficient(0),
  );
  const radical = addExact(multiplyExact(a, addExact(center, center)), b);
  return !compareExact(real, zero) && (!compareExact(offset2, zero) || !compareExact(radical, zero));
}
export function algebra(n: SyntaxNode, render: (node: SyntaxNode) => string): ScientificValue {
  const [body, x, domain] = n.args;
  const unsupported = (message: string): never => {
    throw new LanguageError("LANG004", message, n.span);
  };
  const base = { kind: "Scientific", head: n.text, precision: "exact" } as const;
  if (n.text === "Solve") {
    if (
      body.kind !== "binary" ||
      body.text !== "==" ||
      x.kind !== "symbol" ||
      x.text !== "x" ||
      (domain && (domain.kind !== "symbol" || !["Reals", "Complexes"].includes(domain.text)))
    )
      return unsupported("Use Solve[polynomial == polynomial,x,Reals or Complexes]");
    const p = polynomial("(" + render(body.args[0]) + ")-(" + render(body.args[1]) + ")");
    if (p.terms.some((t) => t.exponent > 2)) return unsupported("Solve supports degree at most two");
    const s = solveMathematicalPolynomial(p, { domain: domain?.text === "Reals" ? "real" : "complex" });
    if (s.status === "limit" || s.status === "partial") return unsupported("Incomplete root set");
    const data =
      s.status === "all"
        ? [[]]
        : s.roots.map((r) => {
            if (!verifies(p, r.value.root)) throw Error("Root failed exact substitution");
            return [{ symbol: "x", value: r.value.root, multiplicity: r.multiplicity }];
          });
    const display =
      "{" + data.map((row) => "{" + row.map((t) => "x->" + print(t.value)).join(",") + "}").join(",") + "}";
    return {
      ...base,
      display,
      data,
      evidence: {
        status: s.status,
        domain: s.domain,
        verification: "exact substitution",
        work: s.usage.work,
      },
    };
  }
  const exclusions: string[] = [];
  function fraction(t: SyntaxNode): [string, string] {
    if (t.kind === "group") return fraction(t.args[0]);
    if (t.kind === "binary" && t.text === "/") {
      const denominator = render(t.args[1]);
      exclusions.push("(" + denominator + ") != 0");
      return [render(t.args[0]), denominator];
    }
    if (n.text === "Together" && t.kind === "binary" && ["+", "-"].includes(t.text)) {
      const [a, b] = fraction(t.args[0]),
        [c, d] = fraction(t.args[1]);
      return ["(" + a + ")*(" + d + ")" + t.text + "(" + c + ")*(" + b + ")", "(" + b + ")*(" + d + ")"];
    }
    return [render(t), "1"];
  }
  const [a, b] = fraction(body).map(polynomial);
  if (!b.terms.length) throw Error("Zero denominator");
  const gcd = gcdMathematicalPolynomials(a, b);
  const reduced = (p: MathematicalPolynomial) =>
    mathematicalPolynomialToAst(divideMathematicalPolynomials(p, gcd).quotient).root;
  const numerator = reduced(a),
    denominator = reduced(b);
  const display =
    print(denominator) === "1" ? print(numerator) : "(" + print(numerator) + ")/(" + print(denominator) + ")";
  return { ...base, display, data: { numerator, denominator }, evidence: { conditions: exclusions } };
}
