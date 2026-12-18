import { validateMathematicalOperation, type MathematicalAst, type MathematicalNode } from "./mathematicalAst";
import { createMathematicalAssumptions, checkMathematicalPredicate, type MathematicalPredicate } from "./mathematicalAssumptions";
import { mathematicalExpressionIdentity } from "./mathematicalIdentity";
import { MATHEMATICAL_DOMAINS, type MathematicalDomain, type MathematicalBranchPolicy } from "./mathematicalTypes";

const bases = ["m","kg","s","A","K","mol","cd"] as const;
export type MathematicalRequestContext = Readonly<{
  domain: MathematicalDomain | "unspecified";
  assumptions: readonly MathematicalPredicate[];
  units: readonly Readonly<{symbolId: string; unit: typeof bases[number]}>[];
  branchPolicy: MathematicalBranchPolicy;
  coordinateFrame: string | null;
  arithmetic: "symbolic" | "exact" | "binary64";
}>;

function fields(raw: unknown, allowed: readonly string[]) {
  if (!raw || typeof raw !== "object" || ![Object.prototype, null].includes(Object.getPrototypeOf(raw)))
    throw TypeError("Expected plain mathematical data.");
  const out: Record<string, unknown> = Object.create(null);
  for (const k of Reflect.ownKeys(raw)) {
    const d = Object.getOwnPropertyDescriptor(raw, k)!;
    if (typeof k !== "string" || !allowed.includes(k) || !d.enumerable || !("value" in d))
      throw TypeError("Invalid mathematical request field.");
    out[k] = d.value;
  }
  return out;
}

function readUnits(raw: unknown, ast: MathematicalAst): MathematicalRequestContext["units"] {
  if (!Array.isArray(raw) || Object.getPrototypeOf(raw) !== Array.prototype || raw.length > ast.symbols.length ||
      Reflect.ownKeys(raw).length !== raw.length + 1) throw TypeError("Invalid unit declarations.");
  const ids = new Set(ast.symbols.map(s => s.id));
  return Object.freeze(Array.from({ length: raw.length }, (_, i) => {
    const d = Object.getOwnPropertyDescriptor(raw, i);
    if (!d?.enumerable || !("value" in d)) throw TypeError("Expected unit data.");
    const {symbolId,unit} = fields(d.value, ["symbolId","unit"]);
    if (typeof symbolId !== "string" || !ids.delete(symbolId) || !bases.some(b => b === unit))
      throw TypeError("Invalid unit or symbol.");
    return Object.freeze({symbolId, unit: unit as typeof bases[number]});
  }));
}

// SI base exponents. Reject unsupported dimensional operations before executing them.
function checkDimensions(ast: MathematicalAst, context: MathematicalRequestContext) {
  const zero = bases.map(() => 0);
  const declared = new Map(context.units.map(u => [u.symbolId, bases.map(b => b === u.unit ? 1 : 0)]));
  const requireSame = (a: number[], b: number[]) => {
    if (a.some((x,i) => x !== b[i])) throw TypeError("Incompatible units.");
    return a;
  };
  function dimension(n: MathematicalNode): number[] {
    switch (n.kind) {
      case "decimal":
        if (context.arithmetic === "exact") throw TypeError("Approximate decimal in exact request.");
        return zero;
      case "symbol": return declared.get(n.id) ?? zero;
      case "negate": return dimension(n.operand);
      case "equation": return requireSame(dimension(n.left), dimension(n.right));
      case "add": return n.args.map(dimension).reduce(requireSame);
      case "list": n.args.forEach(dimension); return zero;
      case "multiply": return n.args.map(dimension).reduce((a,b) => a.map((x,i) => x+b[i]), zero);
      case "divide": {
        const d = dimension(n.denominator);
        return dimension(n.numerator).map((x,i) => x-d[i]);
      }
      case "power": {
        const base = dimension(n.base);
        requireSame(dimension(n.exponent), zero);
        if (!base.some(Boolean)) return zero;
        if (n.exponent.kind !== "integer") throw TypeError("Unsupported dimensional power.");
        const power = Number(n.exponent.value);
        if (!Number.isSafeInteger(power) || Math.abs(power) > 1024) throw TypeError("Unit power limit.");
        return base.map(x => x * power);
      }
      case "call": {
        const args = n.args.map(dimension);
        if (n.name === "abs") return args[0];
        if (n.name === "sqrt") return args[0].map(x => x/2);
        args.forEach(a => requireSame(a,zero));
        return zero;
      }
      default: return zero;
    }
  }
  dimension(ast.root);
}

/** Normalize legacy A02 requests without changing its strict wire decoder. */
export function prepareNativeMathematicalOperation(input: unknown) {
  const {type, payload} = fields(input, ["type","payload"]);
  const data = fields(payload, ["expression","bindings","variableId","context"]);
  const options = "context" in data ? fields(data.context,
    ["domain","assumptions","units","branchPolicy","coordinateFrame","arithmetic"]) : {};
  delete data.context;
  const operation = validateMathematicalOperation({ type, payload: data });
  const ast = operation.payload.expression;
  const numeric = operation.type === "math.numeric.evaluate";
  const { domain = numeric ? "real" : "unspecified", branchPolicy = numeric ? "principal" : "unspecified",
    coordinateFrame = null, arithmetic = numeric ? "binary64" : "symbolic", units = [], assumptions = [] } = options;
  if (domain !== "unspecified" && !MATHEMATICAL_DOMAINS.some(d => d === domain) ||
      branchPolicy !== "principal" && branchPolicy !== "unspecified" ||
      coordinateFrame !== null && (typeof coordinateFrame !== "string" || !/^[A-Za-z][A-Za-z0-9._-]{0,63}$/.test(coordinateFrame)) ||
      (numeric ? arithmetic !== "binary64" || domain !== "real" || branchPolicy !== "principal"
        : arithmetic !== "exact" && arithmetic !== "symbolic"))
    throw TypeError("Unsupported native request context.");
  const local = createMathematicalAssumptions(ast, assumptions, branchPolicy);
  const context: MathematicalRequestContext = Object.freeze({
    domain: domain as MathematicalRequestContext["domain"], branchPolicy, coordinateFrame,
    arithmetic: arithmetic as MathematicalRequestContext["arithmetic"],
    units: readUnits(units, ast), assumptions: local.assumptions,
  });
  const facts = [...local.assumptions];
  if (context.domain !== "unspecified") {
    for (const s of ast.symbols) {
      const predicate = {kind:"domain", symbolId:s.id, domain:context.domain} as const;
      if (checkMathematicalPredicate(local,predicate) !== "true") facts.push(predicate);
    }
  }
  const scope = createMathematicalAssumptions(ast, facts, branchPolicy);
  checkDimensions(ast, context);
  const domains = ast.symbols.flatMap(({id:symbolId}) => {
    const d = MATHEMATICAL_DOMAINS.find(domain => checkMathematicalPredicate(scope,{kind:"domain",symbolId,domain}) === "true");
    return d ? [{symbolId,domain:d}] : [];
  });
  return { operation, scope, context, expressionId: mathematicalExpressionIdentity(ast, {domains}),
    request: {type: operation.type, payload: {...operation.payload, context}} };
}
