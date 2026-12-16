import {
  MATHEMATICAL_AST_LIMITS, validateMathematicalAst,
  type MathematicalAst, type MathematicalLiteral, type MathematicalNode,
} from "./mathematicalAst";

/** Mathematical contract only: no numerical evaluation, rounding or algebraic rewriting. */
export const MATHEMATICAL_TYPES_VERSION = 1 as const;
export const MATHEMATICAL_DOMAINS = Object.freeze(["integer", "rational", "real", "complex"] as const);
export type MathematicalDomain = typeof MATHEMATICAL_DOMAINS[number];
export type MathematicalExactness = "exact" | "approximate" | "unknown";
export type MathematicalBranchPolicy = "unspecified" | "principal";
export type MathematicalScalarType = Readonly<{
  kind: "scalar"; domain: MathematicalDomain; exactness: MathematicalExactness;
}>;
export type MathematicalType =
  | MathematicalScalarType
  | Readonly<{ kind: "vector"; length: number; element: MathematicalScalarType }>
  | Readonly<{ kind: "matrix"; rows: number; columns: number; element: MathematicalScalarType }>
  | Readonly<{ kind: "interval"; element: MathematicalScalarType; lowerClosed: boolean; upperClosed: boolean }>
  | Readonly<{ kind: "finite-set"; element: MathematicalScalarType }>
  | Readonly<{ kind: "equation"; element: MathematicalScalarType }>
  | Readonly<{ kind: "function"; parameters: readonly MathematicalScalarType[]; result: MathematicalScalarType }>
  | Readonly<{ kind: "parameter"; id: string; valueType: MathematicalScalarType }>;

export type MathematicalScalarValue = MathematicalLiteral | Readonly<{
  kind: "complex"; real: MathematicalLiteral; imaginary: MathematicalLiteral;
}>;
export type MathematicalDiagnostic = Readonly<{
  code: "unknown-symbol-type" | "incompatible-shape" | "unsupported-operation" |
    "domain-check-required" | "branch-policy-required" | "ambiguous-collection";
  message: string;
}>;
/** Conditions are obligations, not assertions or a proven predicate language (MK-A05). */
export type MathematicalTypeCondition = Readonly<{
  requirement: "nonzero" | "nonnegative" | "positive" | "defined";
  target: "right-operand" | "expression";
}>;
export type MathematicalResult<T> =
  | Readonly<{ schemaVersion: 1; status: "value"; value: T; diagnostics: readonly MathematicalDiagnostic[] }>
  | Readonly<{ schemaVersion: 1; status: "conditional"; value: T; conditions: readonly MathematicalTypeCondition[]; branchPolicy: MathematicalBranchPolicy; diagnostics: readonly MathematicalDiagnostic[] }>
  | Readonly<{ schemaVersion: 1; status: "unresolved"; diagnostics: readonly MathematicalDiagnostic[] }>
  | Readonly<{ schemaVersion: 1; status: "unsupported"; diagnostics: readonly MathematicalDiagnostic[] }>;
export type MathematicalTypeResult = MathematicalResult<MathematicalType>;
export type MathematicalCoercion = "identity" | "widening" | "explicit-approximation-required" | "unsupported";
export type MathematicalBinaryOperation = "add" | "multiply" | "divide";
export type MathematicalSymbolTypes = readonly Readonly<{ symbolId: string; type: MathematicalScalarType }>[];

const invalid = (message: string): never => { throw new TypeError(message); };
const maxDimension = MATHEMATICAL_AST_LIMITS.maxItems;
const maxCells = MATHEMATICAL_AST_LIMITS.maxNodes;
const identifier = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const domainRank = (domain: MathematicalDomain): number => MATHEMATICAL_DOMAINS.indexOf(domain);

function data(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return invalid("Expected mathematical JSON record");
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return invalid("Expected plain mathematical JSON record");
  const keys = Reflect.ownKeys(value);
  if (keys.length > 8) return invalid("Too many mathematical fields");
  const copy: Record<string, unknown> = Object.create(null);
  for (const key of keys) {
    if (typeof key !== "string") return invalid("Unexpected symbol key");
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !descriptor.enumerable || !("value" in descriptor)) return invalid("Expected mathematical data field");
    copy[key] = descriptor.value;
  }
  return copy;
}
function fields(value: Record<string, unknown>, expected: readonly string[]): void {
  if (Object.keys(value).length !== expected.length ||
      expected.some(key => !Object.prototype.hasOwnProperty.call(value, key))) invalid("Unexpected or missing mathematical fields");
}
function items(value: unknown, limit: number): unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype || value.length > limit ||
      Reflect.ownKeys(value).length !== value.length + 1) return invalid("Invalid mathematical list");
  return Array.from({ length: value.length }, (_, i) => {
    const d = Object.getOwnPropertyDescriptor(value, String(i));
    if (!d || !d.enumerable || !("value" in d)) return invalid("Invalid mathematical list element");
    return d.value;
  });
}
function dimension(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= maxDimension
    ? value : invalid("Invalid mathematical dimension");
}
function id(value: unknown): string {
  return typeof value === "string" && identifier.exec(value)?.[0] === value ? value : invalid("Invalid mathematical identifier");
}
function flag(value: unknown): boolean {
  return typeof value === "boolean" ? value : invalid("Expected boolean");
}

function scalar(domain: MathematicalDomain, exactness: MathematicalExactness): MathematicalScalarType {
  return Object.freeze({ kind: "scalar", domain, exactness });
}
function scalarType(input: unknown): MathematicalScalarType {
  const x = data(input);
  fields(x, ["kind", "domain", "exactness"]);
  if (x.kind !== "scalar" || !MATHEMATICAL_DOMAINS.some(d => d === x.domain) ||
      (x.exactness !== "exact" && x.exactness !== "approximate" && x.exactness !== "unknown"))
    return invalid("Invalid scalar type");
  const domain = x.domain as MathematicalDomain;
  if ((domain === "integer" || domain === "rational") && x.exactness !== "exact")
    return invalid("Integer and rational representations must be exact");
  return scalar(domain, x.exactness);
}

/** Closed, shallow descriptor grammar. No implicit interpretation of legacy list ASTs. */
export function validateMathematicalType(input: unknown): MathematicalType {
  const x = data(input);
  switch (x.kind) {
    case "scalar": return scalarType(x);
    case "vector":
      fields(x, ["kind", "length", "element"]);
      return Object.freeze({ kind: x.kind, length: dimension(x.length), element: scalarType(x.element) });
    case "matrix": {
      fields(x, ["kind", "rows", "columns", "element"]);
      const rows = dimension(x.rows);
      const columns = dimension(x.columns);
      if (rows * columns > maxCells) return invalid("Matrix exceeds cell budget");
      return Object.freeze({ kind: x.kind, rows, columns, element: scalarType(x.element) });
    }
    case "interval": {
      fields(x, ["kind", "element", "lowerClosed", "upperClosed"]);
      const element = scalarType(x.element);
      // Integers and rationals can embed into real intervals, but an interval is not a discrete set.
      if (element.domain !== "real") return invalid("Intervals require real scalar endpoints");
      return Object.freeze({ kind: x.kind, element, lowerClosed: flag(x.lowerClosed), upperClosed: flag(x.upperClosed) });
    }
    case "finite-set": case "equation":
      fields(x, ["kind", "element"]);
      return Object.freeze({ kind: x.kind, element: scalarType(x.element) });
    case "function":
      fields(x, ["kind", "parameters", "result"]);
      return Object.freeze({ kind: x.kind,
        parameters: Object.freeze(items(x.parameters, MATHEMATICAL_AST_LIMITS.maxSymbols).map(scalarType)),
        result: scalarType(x.result) });
    case "parameter":
      fields(x, ["kind", "id", "valueType"]);
      return Object.freeze({ kind: x.kind, id: id(x.id), valueType: scalarType(x.valueType) });
    default: return invalid("Unsupported mathematical type");
  }
}

function checkedLiteral(input: unknown): MathematicalLiteral {
  const node = validateMathematicalAst({ schemaVersion: 1, symbols: [], root: input }).root;
  if (node.kind !== "integer" && node.kind !== "rational" && node.kind !== "decimal")
    return invalid("Expected numeric literal");
  return node;
}
export function validateMathematicalScalarValue(input: unknown): MathematicalScalarValue {
  const x = data(input);
  if (x.kind !== "complex") return checkedLiteral(x);
  fields(x, ["kind", "real", "imaginary"]);
  return Object.freeze({ kind: "complex", real: checkedLiteral(x.real), imaginary: checkedLiteral(x.imaginary) });
}
export function typeOfMathematicalScalarValue(input: unknown): MathematicalScalarType {
  const value = validateMathematicalScalarValue(input);
  switch (value.kind) {
    case "integer": return scalar("integer", "exact");
    case "rational": return scalar("rational", "exact");
    case "decimal": return scalar("real", "approximate");
    case "complex": return scalar("complex", value.real.kind === "decimal" || value.imaginary.kind === "decimal" ? "approximate" : "exact");
  }
}

/** Classification only; no actual conversion to floating point. */
export function classifyMathematicalCoercion(source: unknown, target: unknown): MathematicalCoercion {
  const a = scalarType(source);
  const b = scalarType(target);
  if (domainRank(a.domain) > domainRank(b.domain)) return "unsupported";
  if (a.exactness !== b.exactness) {
    if (a.exactness === "exact" && b.exactness === "approximate") return "explicit-approximation-required";
    // Unknown exactness must not acquire an accuracy guarantee; unknown is metadata, not a conversion.
    return "unsupported";
  }
  return a.domain === b.domain ? "identity" : "widening";
}
function joined(a: MathematicalScalarType, b: MathematicalScalarType, division = false): MathematicalScalarType {
  const rank = Math.max(domainRank(a.domain), domainRank(b.domain), division ? 1 : 0);
  const exactness = a.exactness === "approximate" || b.exactness === "approximate" ? "approximate"
    : a.exactness === "unknown" || b.exactness === "unknown" ? "unknown" : "exact";
  return scalar(MATHEMATICAL_DOMAINS[rank]!, exactness);
}
const diagnostic = (code: MathematicalDiagnostic["code"], message: string): MathematicalDiagnostic => Object.freeze({ code, message });
function unavailable(status: "unresolved" | "unsupported", code: MathematicalDiagnostic["code"], message: string): MathematicalTypeResult {
  const diagnostics = Object.freeze([diagnostic(code, message)]);
  return status === "unresolved" ? Object.freeze({ schemaVersion: 1, status: "unresolved", diagnostics })
    : Object.freeze({ schemaVersion: 1, status: "unsupported", diagnostics });
}
function result(type: MathematicalType, requirements: readonly MathematicalTypeCondition[] = [],
  branchPolicy: MathematicalBranchPolicy = "unspecified"): MathematicalTypeResult {
  const value = validateMathematicalType(type);
  if (requirements.length === 0) return Object.freeze({ schemaVersion: 1, status: "value", value, diagnostics: Object.freeze([]) });
  return Object.freeze({ schemaVersion: 1, status: "conditional", value, branchPolicy,
    conditions: Object.freeze(requirements.map(c => Object.freeze({ ...c }))),
    diagnostics: Object.freeze([diagnostic("domain-check-required", "Mathematical domain obligations remain unverified")]) });
}
const scalarOf = (type: MathematicalType): MathematicalScalarType | undefined =>
  type.kind === "scalar" ? type : type.kind === "matrix" || type.kind === "vector" ? type.element : undefined;
const incompatible = () => unavailable("unsupported", "incompatible-shape", "Incompatible operand dimensions");
const unsupported = () => unavailable("unsupported", "unsupported-operation", "Operation is not supported for these mathematical types");
const nonzero = Object.freeze({ requirement: "nonzero", target: "right-operand" } as const);

/** Conservative shape/domain inference: scalar operations, same-shape addition and standard linear products. */
export function inferMathematicalBinaryType(operation: MathematicalBinaryOperation, left: unknown, right: unknown): MathematicalTypeResult {
  const a = validateMathematicalType(left);
  const b = validateMathematicalType(right);
  if (operation !== "add" && operation !== "multiply" && operation !== "divide") return invalid("Unknown mathematical binary operation");
  const ae = scalarOf(a);
  const be = scalarOf(b);
  if (!ae || !be) return unsupported();
  const element = joined(ae, be, operation === "divide");
  if (a.kind === "scalar" && b.kind === "scalar") return result(element, operation === "divide" ? [nonzero] : []);
  if (operation === "add") {
    if (a.kind === "vector" && b.kind === "vector") return a.length === b.length ? result({ kind: "vector", length: a.length, element }) : incompatible();
    if (a.kind === "matrix" && b.kind === "matrix") return a.rows === b.rows && a.columns === b.columns
      ? result({ kind: "matrix", rows: a.rows, columns: a.columns, element }) : incompatible();
    return incompatible();
  }
  if (operation === "divide") {
    if (b.kind !== "scalar") return unsupported();
    if (a.kind === "vector" || a.kind === "matrix") return result({ ...a, element }, [nonzero]);
    return unsupported();
  }
  if (a.kind === "scalar" && (b.kind === "vector" || b.kind === "matrix")) return result({ ...b, element });
  if (b.kind === "scalar" && (a.kind === "vector" || a.kind === "matrix")) return result({ ...a, element });
  if (a.kind === "matrix" && b.kind === "matrix") return a.columns === b.rows && a.rows * b.columns <= maxCells
    ? result({ kind: "matrix", rows: a.rows, columns: b.columns, element }) : incompatible();
  if (a.kind === "matrix" && b.kind === "vector") return a.columns === b.length
    ? result({ kind: "vector", length: a.rows, element }) : incompatible();
  // Vector-vector product is ambiguous (dot, outer, cross, component-wise).
  return unsupported();
}

/**
 * Infer a conservative type for the existing portable AST without changing its schema.
 * Branch-sensitive operations are explicitly unresolved if domain/branch context is absent.
 * Successful inference is only shape/domain metadata, never a proof of definedness or evaluation.
 */
export function inferMathematicalAstType(input: unknown, bindings: MathematicalSymbolTypes = [], branchPolicy: MathematicalBranchPolicy = "unspecified"): MathematicalTypeResult {
  const ast: MathematicalAst = validateMathematicalAst(input);
  if (branchPolicy !== "unspecified" && branchPolicy !== "principal") return invalid("Unknown branch policy");
  const symbolIds = new Set(ast.symbols.map(s => s.id));
  const types = new Map<string, MathematicalScalarType>();
  for (const raw of items(bindings, MATHEMATICAL_AST_LIMITS.maxSymbols)) {
    const binding = data(raw);
    fields(binding, ["symbolId", "type"]);
    const symbolId = id(binding.symbolId);
    if (!symbolIds.has(symbolId) || types.has(symbolId)) return invalid("Unknown or duplicate symbol type");
    types.set(symbolId, scalarType(binding.type));
  }
  function infer(node: MathematicalNode): MathematicalTypeResult {
    switch (node.kind) {
      case "integer": case "rational": case "decimal": return result(typeOfMathematicalScalarValue(node));
      case "constant": return result(scalar(node.name === "i" ? "complex" : "real", "exact"));
      case "symbol": {
        const type = types.get(node.id);
        return type ? result(type) : unavailable("unresolved", "unknown-symbol-type", "Free symbol has no declared scalar type");
      }
      case "list": return unavailable("unresolved", "ambiguous-collection", "List does not declare vector, matrix or set semantics");
      case "negate": {
        const child = infer(node.operand);
        if (child.status === "value") return child.value.kind === "scalar" ? child : unsupported();
        return child.status === "conditional" ? unavailable("unresolved", "domain-check-required", "Nested domain obligations require MK-A05") : child;
      }
      case "equation": case "divide": {
        const a = infer(node.kind === "equation" ? node.left : node.numerator);
        const b = infer(node.kind === "equation" ? node.right : node.denominator);
        if (a.status === "unsupported" || a.status === "unresolved") return a;
        if (b.status === "unsupported" || b.status === "unresolved") return b;
        if (a.status === "conditional" || b.status === "conditional")
          return unavailable("unresolved", "domain-check-required", "Nested domain obligations require MK-A05");
        if (a.value.kind !== "scalar" || b.value.kind !== "scalar") return unsupported();
        return node.kind === "divide" ? inferMathematicalBinaryType("divide", a.value, b.value)
          : result({ kind: "equation", element: joined(a.value, b.value) });
      }
      case "add": case "multiply": {
        // Do not lose or misattribute conditional subexpression obligations.
        let current: MathematicalScalarType | undefined;
        for (const arg of node.args) {
          const next = infer(arg);
          if (next.status === "unsupported" || next.status === "unresolved") return next;
          if (next.status === "conditional") return unavailable("unresolved", "domain-check-required", "Nested domain obligations require MK-A05");
          if (next.value.kind !== "scalar") return unsupported();
          current = current ? joined(current, next.value) : next.value;
        }
        return result(current!);
      }
      case "power": case "call": {
        if(node.kind==="call"&&node.args.length===2)return unavailable("unresolved","domain-check-required","Binary special-function domain is checked by the real numerical kernel.");
        const arg = infer(node.kind === "power" ? node.base : node.args[0]);
        if (arg.status === "unsupported" || arg.status === "unresolved") return arg;
        if (arg.status === "conditional") return unavailable("unresolved", "domain-check-required", "Nested domain obligations require MK-A05");
        if (arg.value.kind !== "scalar") return unsupported();
        if (node.kind === "call" && node.name === "abs")
          return result(scalar(arg.value.domain === "complex" ? "real" : arg.value.domain, arg.value.exactness));
        if (node.kind === "power") {
          const exp = infer(node.exponent);
          if (exp.status === "unsupported" || exp.status === "unresolved") return exp;
          if (exp.status === "conditional" || exp.value.kind !== "scalar") return unsupported();
          if ((arg.value.domain === "complex" || exp.value.domain === "complex") && branchPolicy === "unspecified")
            return unavailable("unresolved", "branch-policy-required", "Complex powers require explicit branch semantics");
          // Exponent signs, zero-base constraints and branch cuts need later semantic rules.
          return unavailable("unresolved", "domain-check-required", "Power domain requires semantic rules (MK-A05)");
        }
        const complex = arg.value.domain === "complex";
        const branchSensitive = ["sqrt", "ln", "log10", "log2", "asin", "acos", "atan"].includes(node.name);
        if (complex && branchSensitive && branchPolicy === "unspecified")
          return unavailable("unresolved", "branch-policy-required", "Complex function requires explicit branch semantics");
        // Preserve symbolic exactness: an exact sin(1) is not a floating-point approximation.
        const type = scalar(complex ? "complex" : "real", arg.value.exactness);
        // All function definedness/real interval restrictions are deliberately deferred.
        return result(type, [{ requirement: "defined", target: "expression" }], complex && branchSensitive ? branchPolicy : "unspecified");
      }
    }
  }
  return infer(ast.root);
}
