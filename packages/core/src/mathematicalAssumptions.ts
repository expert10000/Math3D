import { MATHEMATICAL_AST_LIMITS, validateMathematicalAst, type MathematicalAst,
  type MathematicalNode, type MathematicalSymbol } from "./mathematicalAst";
import { compareExact, makeExactInteger, validateExactMathematicalValue,
  type MathematicalExactValue } from "./mathematicalExactArithmetic";
import { MATHEMATICAL_DOMAINS, type MathematicalBranchPolicy, type MathematicalDomain } from "./mathematicalTypes";

/** Scoped predicates over free scalar symbols; not a general theorem prover. */
export type MathematicalTruth = "true" | "false" | "unknown";
export type MathematicalRelation = "eq" | "neq" | "lt" | "le" | "gt" | "ge";
export type MathematicalPredicate =
  | Readonly<{ kind: "domain"; symbolId: string; domain: MathematicalDomain }>
  | Readonly<{ kind: "comparison"; symbolId: string; relation: MathematicalRelation; value: MathematicalExactValue }>;
export type MathematicalAssumptionContext = Readonly<{
  schemaVersion: 1;
  symbols: readonly MathematicalSymbol[];
  assumptions: readonly MathematicalPredicate[];
  branchPolicy: MathematicalBranchPolicy;
}>;
export type MathematicalRuleCondition = Readonly<{
  predicate: MathematicalPredicate;
  role: "required-assumption" | "source-domain";
  truth: MathematicalTruth;
}>;
/** A candidate value is never unconditional if a source-domain obligation is unresolved. */
export type MathematicalRewriteResult = Readonly<{
  schemaVersion: 1;
  status: "value" | "conditional" | "unchanged" | "undefined";
  source: MathematicalAst;
  expression: MathematicalAst;
  context: MathematicalAssumptionContext;
  conditions: readonly MathematicalRuleCondition[];
  rule: "real-square-root" | "difference-of-squares" | "self-division" | "zero-exponent" | null;
}>;

type Bound = { value: MathematicalExactValue; closed: boolean };
type Facts = { rank?: number; lower?: Bound; upper?: Bound; excluded: MathematicalExactValue[] };
const zero = makeExactInteger("0"), one = makeExactInteger("1");
const rank = (d: MathematicalDomain) => MATHEMATICAL_DOMAINS.indexOf(d);
const cmp = compareExact;
const relations = ["eq", "neq", "lt", "le", "gt", "ge"] as const;
const contexts = new WeakMap<MathematicalAssumptionContext, ReadonlyMap<string, Facts>>();
const invalid = (message: string): never => { throw new TypeError(message); };
const contradiction = (id: string): never => invalid("Contradictory assumptions for symbol " + id);

function ownRecord(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value) ||
      (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null))
    return invalid("Expected assumption record");
  const keys = Reflect.ownKeys(value);
  if (keys.length > 4) return invalid("Unexpected assumption fields");
  const result: Record<string, unknown> = Object.create(null);
  for (const k of keys) {
    if (typeof k !== "string") return invalid("Invalid assumption field");
    const d = Object.getOwnPropertyDescriptor(value, k);
    if (!d || !d.enumerable || !("value" in d)) return invalid("Expected plain assumption data");
    result[k] = d.value;
  }
  return result;
}
function checkedPredicate(raw: unknown, symbols: readonly MathematicalSymbol[]): MathematicalPredicate {
  const x = ownRecord(raw);
  const symbolId = x.symbolId;
  if (typeof symbolId !== "string" || !symbols.some(s => s.id === symbolId)) return invalid("Unknown assumption symbol");
  if (x.kind === "domain" && Object.keys(x).length === 3 && MATHEMATICAL_DOMAINS.some(d => d === x.domain))
    return Object.freeze({ kind: "domain", symbolId, domain: x.domain as MathematicalDomain });
  if (x.kind === "comparison" && Object.keys(x).length === 4 && relations.some(r => r === x.relation))
    return Object.freeze({ kind: "comparison", symbolId, relation: x.relation as MathematicalRelation,
      value: validateExactMathematicalValue(x.value) });
  return invalid("Unsupported assumption predicate");
}
function narrower(f: Facts, r: number) { f.rank = f.rank === undefined ? r : Math.min(f.rank, r); }
function tighten(f: Facts, key: "lower" | "upper", value: MathematicalExactValue, closed: boolean) {
  const current = f[key];
  const order = current ? cmp(value, current.value) : 0;
  if (!current || (key === "lower" ? order > 0 : order < 0) || (order === 0 && !closed))
    f[key] = { value, closed };
}
function exactRank(v: MathematicalExactValue) {
  return v.kind === "integer" || v.denominator === "1" ? rank("integer") : rank("rational");
}
function apply(f: Facts, p: MathematicalPredicate) {
  if (p.kind === "domain") { narrower(f, rank(p.domain)); return; }
  const { relation: r, value: v } = p;
  if (r === "neq") { f.excluded.push(v); return; }
  narrower(f, r === "eq" ? exactRank(v) : rank("real"));
  if (r === "eq" || r === "gt" || r === "ge") tighten(f, "lower", v, r !== "gt");
  if (r === "eq" || r === "lt" || r === "le") tighten(f, "upper", v, r !== "lt");
}
// Exact rounding on bounded rational endpoints, no floating-point comparison.
function integerBound(b: Bound, lower: boolean): bigint {
  const n = BigInt(b.value.kind === "integer" ? b.value.value : b.value.numerator);
  const d = b.value.kind === "integer" ? 1n : BigInt(b.value.denominator);
  const q = n / d, rem = n % d;
  if (lower) return q + (rem > 0n || (rem === 0n && !b.closed) ? 1n : 0n);
  return q - (rem < 0n || (rem === 0n && !b.closed) ? 1n : 0n);
}
function consistent(id: string, f: Facts): void {
  if (!f.lower || !f.upper) return;
  const order = cmp(f.lower.value, f.upper.value);
  if (order > 0 || (order === 0 && (!f.lower.closed || !f.upper.closed))) contradiction(id);
  if (order === 0 && f.excluded.some(v => cmp(v, f.lower!.value) === 0)) contradiction(id);
  if (f.rank === rank("integer")) {
    const lo = integerBound(f.lower, true), hi = integerBound(f.upper, false);
    if (lo > hi) contradiction(id);
    // If the finite integer interval could be exhausted by exclusions, count distinct exclusions.
    if (hi - lo < BigInt(f.excluded.length)) {
      const excluded = new Set(f.excluded.filter(v => exactRank(v) === rank("integer"))
        .map(v => BigInt(v.kind === "integer" ? v.value : v.numerator))
        .filter(n => n >= lo && n <= hi));
      if (BigInt(excluded.size) === hi - lo + 1n) contradiction(id);
    }
  }
}

/** Assumptions are detached and immutable, local to the AST symbol table. Ordered bounds imply real. */
export function createMathematicalAssumptions(astInput: unknown, assumptions: unknown = [],
  branchPolicy: MathematicalBranchPolicy = "unspecified"): MathematicalAssumptionContext {
  const ast = validateMathematicalAst(astInput);
  if (branchPolicy !== "unspecified" && branchPolicy !== "principal") return invalid("Invalid branch policy");
  if (!Array.isArray(assumptions) || Object.getPrototypeOf(assumptions) !== Array.prototype ||
      assumptions.length > MATHEMATICAL_AST_LIMITS.maxItems || Reflect.ownKeys(assumptions).length !== assumptions.length + 1)
    return invalid("Invalid assumptions array");
  const facts = new Map<string, Facts>(ast.symbols.map(s => [s.id, { excluded: [] }]));
  const predicates: MathematicalPredicate[] = [];
  for (let i = 0; i < assumptions.length; i++) {
    const d = Object.getOwnPropertyDescriptor(assumptions, String(i));
    if (!d || !d.enumerable || !("value" in d)) return invalid("Invalid assumption element");
    const p = checkedPredicate(d.value, ast.symbols);
    predicates.push(p); apply(facts.get(p.symbolId)!, p);
  }
  for (const [id, f] of facts) consistent(id, f);
  const context = Object.freeze({ schemaVersion: 1 as const, symbols: ast.symbols,
    assumptions: Object.freeze(predicates), branchPolicy });
  contexts.set(context, facts);
  return context;
}
function factsFor(context: MathematicalAssumptionContext) {
  return contexts.get(context) ?? invalid("Use createMathematicalAssumptions to validate the context");
}
function evaluate(f: Facts, p: MathematicalPredicate): MathematicalTruth {
  if (p.kind === "domain") {
    if (f.rank !== undefined && f.rank <= rank(p.domain)) return "true";
    if (p.domain === "integer" && f.lower && f.upper && cmp(f.lower.value, f.upper.value) === 0 &&
        exactRank(f.lower.value) > rank("integer")) return "false";
    return "unknown";
  }
  const { relation: r, value: v } = p;
  const lo = f.lower ? cmp(f.lower.value, v) : undefined;
  const hi = f.upper ? cmp(f.upper.value, v) : undefined;
  const excluded = f.excluded.some(e => cmp(e, v) === 0);
  const above = lo === 1 || (lo === 0 && (!f.lower!.closed || excluded));
  const below = hi === -1 || (hi === 0 && (!f.upper!.closed || excluded));
  const equal = lo === 0 && hi === 0 && f.lower!.closed && f.upper!.closed;
  const unequal = above || below || excluded || (f.rank === rank("integer") && exactRank(v) > rank("integer"));
  switch (r) {
    case "eq": return equal ? "true" : unequal ? "false" : "unknown";
    case "neq": return unequal ? "true" : equal ? "false" : "unknown";
    case "gt": return above ? "true" : hi !== undefined && hi <= 0 ? "false" : "unknown";
    case "ge": return lo !== undefined && lo >= 0 ? "true" : below ? "false" : "unknown";
    case "lt": return below ? "true" : lo !== undefined && lo >= 0 ? "false" : "unknown";
    case "le": return hi !== undefined && hi <= 0 ? "true" : above ? "false" : "unknown";
  }
}
export function checkMathematicalPredicate(context: MathematicalAssumptionContext, predicate: unknown): MathematicalTruth {
  const facts = factsFor(context);
  const p = checkedPredicate(predicate, context.symbols);
  return evaluate(facts.get(p.symbolId)!, p);
}

const domain = (symbolId: string, d: MathematicalDomain): MathematicalPredicate =>
  ({ kind: "domain", symbolId, domain: d });
const comparison = (symbolId: string, relation: MathematicalRelation, value: MathematicalExactValue): MathematicalPredicate =>
  ({ kind: "comparison", symbolId, relation, value });
const isInteger = (node: MathematicalNode, value: string) => node.kind === "integer" && node.value === value;
function isSquareOf(node: MathematicalNode, id: string): boolean {
  return node.kind === "power" && node.base.kind === "symbol" && node.base.id === id && isInteger(node.exponent, "2");
}
function subtractOneSymbol(node: MathematicalNode): string | undefined {
  if (node.kind !== "add" || node.args.length !== 2) return undefined;
  const [a, b] = node.args;
  return a.kind === "symbol" && (isInteger(b, "-1") || (b.kind === "negate" && isInteger(b.operand, "1"))) ? a.id : undefined;
}

/** Validate an already checked AST against a factory-created context's full symbol table. */
export function assertMathematicalAssumptionScope(ast: MathematicalAst, context: MathematicalAssumptionContext): void {
  factsFor(context);
  if (ast.symbols.length !== context.symbols.length ||
      ast.symbols.some((s, i) => s.id !== context.symbols[i].id || s.name !== context.symbols[i].name))
    return invalid("Assumption context belongs to a different symbol table");
}

/** Deliberately root-only examples for A05, not the general B-track simplifier.
 * All output uses the unchanged portable AST. No complex branch identities are attempted.
 */
export function rewriteMathematicalWithAssumptions(astInput: unknown,
  context: MathematicalAssumptionContext): MathematicalRewriteResult {
  const ast = validateMathematicalAst(astInput);
  assertMathematicalAssumptionScope(ast, context);
  const conditions: MathematicalRuleCondition[] = [];
  const require = (p: MathematicalPredicate, role: MathematicalRuleCondition["role"]) => {
    const predicate = checkedPredicate(p, ast.symbols);
    const truth = checkMathematicalPredicate(context, predicate);
    conditions.push(Object.freeze({ predicate, role, truth }));
    return truth;
  };
  const finish = (status: MathematicalRewriteResult["status"], node: MathematicalNode,
    rule: MathematicalRewriteResult["rule"]): MathematicalRewriteResult =>
    Object.freeze({ schemaVersion: 1, status, source: ast,
      expression: validateMathematicalAst({ ...ast, root: node }), context,
      conditions: Object.freeze(conditions), rule });
  const guarded = (node: MathematicalNode, rule: NonNullable<MathematicalRewriteResult["rule"]>) => {
    if (conditions.some(c => c.truth === "false")) return finish("undefined", ast.root, rule);
    return finish(conditions.some(c => c.truth === "unknown") ? "conditional" : "value", node, rule);
  };
  const root = ast.root;
  if (root.kind === "call" && root.name === "sqrt") {
    const arg = root.args[0];
    if (arg.kind === "power" && arg.base.kind === "symbol" && isInteger(arg.exponent, "2")) {
      const x = arg.base;
      if (require(domain(x.id, "real"), "required-assumption") !== "true")
        return finish("unchanged", root, null);
      const nonnegative = comparison(x.id, "ge", zero);
      if (checkMathematicalPredicate(context, nonnegative) === "true") {
        require(nonnegative, "required-assumption");
        return guarded(x, "real-square-root");
      }
      return guarded({ kind: "call", name: "abs", args: [x] }, "real-square-root");
    }
  }
  if (root.kind === "divide") {
    const n = root.numerator, d = root.denominator;
    const id = subtractOneSymbol(d);
    if (id && n.kind === "add" && n.args.length === 2 && isSquareOf(n.args[0], id) &&
        (isInteger(n.args[1], "-1") || (n.args[1].kind === "negate" && isInteger(n.args[1].operand, "1")))) {
      require(domain(id, "complex"), "required-assumption");
      require(comparison(id, "neq", one), "source-domain");
      return guarded({ kind: "add", args: [{ kind: "symbol", id }, one] }, "difference-of-squares");
    }
    if (n.kind === "symbol" && d.kind === "symbol" && n.id === d.id) {
      require(domain(n.id, "complex"), "required-assumption");
      require(comparison(n.id, "neq", zero), "source-domain");
      return guarded(one, "self-division");
    }
  }
  if (root.kind === "power" && root.base.kind === "symbol" && isInteger(root.exponent, "0")) {
    require(domain(root.base.id, "complex"), "required-assumption");
    require(comparison(root.base.id, "neq", zero), "source-domain");
    return guarded(one, "zero-exponent");
  }
  return finish("unchanged", root, null);
}
