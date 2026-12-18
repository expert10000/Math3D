import { structuralHash } from "./documentIdentity";
import { validateMathematicalAst, type MathematicalNode } from "./mathematicalAst";
import { MATHEMATICAL_DOMAINS, type MathematicalDomain } from "./mathematicalTypes";
import { makeExactRational } from "./mathematicalExactArithmetic";

/** Explicit exact input. Ordinary v1 decimal nodes remain approximate. */
export function exactMathematicalDecimal(text: string) {
  if (typeof text !== "string" || text.length > 256 || !/^-?\d+(?:\.\d+)?$/.test(text))
    throw new TypeError("Expected bounded decimal digits.");
  const [whole, fraction = ""] = text.split(".");
  return makeExactRational(BigInt(whole + fraction).toString(), "1" + "0".repeat(fraction.length));
}

export type MathematicalScope = Readonly<{
  // V1 bodies contain symbol references. Enclosing binders are ordered outermost first.
  binders?: readonly Readonly<{ symbolId: string; kind: "lambda" | "sum" | "integral" }>[];
  domains?: readonly Readonly<{ symbolId: string; domain: MathematicalDomain }>[];
}>;

/** Identity of a scoped body. Keep hashMathematicalAst for byte-compatible v1 provenance.
 * Free IDs refer to the caller's namespace. Labels, unused declarations and parser spans
 * never identify variables. Bound references use lexical distance (de Bruijn indices).
 */
export function mathematicalExpressionIdentity(input: unknown, scope: MathematicalScope = {}) {
  const ast = validateMathematicalAst(input);
  const ids = new Set(ast.symbols.map(s => s.id));
  const types = new Map<string, MathematicalDomain>();
  const binders = scope.binders ?? [], domains = scope.domains ?? [];
  if (!Array.isArray(binders) || !Array.isArray(domains) || binders.length > ids.size || domains.length > ids.size)
    throw new TypeError("Invalid expression scope.");
  for (const { symbolId, domain } of domains) {
    if (!ids.has(symbolId) || types.has(symbolId) || !MATHEMATICAL_DOMAINS.includes(domain))
      throw new TypeError("Invalid symbol domain.");
    types.set(symbolId, domain);
  }
  const slots = new Map<string, number>();
  const signature = binders.map(({ symbolId, kind }, i) => {
    if (!ids.has(symbolId) || slots.has(symbolId) || !["lambda","sum","integral"].includes(kind))
      throw new TypeError("Invalid binder.");
    slots.set(symbolId, binders.length - i - 1);
    return [kind, types.get(symbolId) ?? null];
  });
  function encode(n: MathematicalNode): unknown {
    switch (n.kind) {
      case "symbol": return slots.has(n.id) ? ["bound", slots.get(n.id)] : ["free", n.id, types.get(n.id) ?? null];
      case "call": return [n.kind, n.name, ...n.args.map(encode)];
      case "negate": return [n.kind, encode(n.operand)];
      case "divide": return [n.kind, encode(n.numerator), encode(n.denominator)];
      case "power": return [n.kind, encode(n.base), encode(n.exponent)];
      case "equation": return [n.kind, encode(n.left), encode(n.right)];
      case "add": case "multiply": case "list": return [n.kind, ...n.args.map(encode)];
      default: return n;
    }
  }
  return structuralHash({ schema: "math3d.semantic.v1", signature, body: encode(ast.root) });
}
