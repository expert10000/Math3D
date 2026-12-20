import {NATIVE_BINARY_SPECIAL_FUNCTIONS,isNativeBinarySpecialFunction,type NativeBinarySpecialFunction} from "./nativeSpecialFunctionsBinary";
import {NATIVE_SPECIAL_FUNCTIONS} from "./nativeSpecialFunctions";
import { canonicalJsonStringify, structuralHash } from "./documentIdentity";
import { euclideanBigIntGcd } from "./mathematicalIntegerPrimitives";

/** Portable mathematical payload, distinct from the existing profile-specific parser AST. */
export const MATHEMATICAL_AST_VERSION = 1 as const;
export const MATHEMATICAL_AST_LIMITS = Object.freeze({
  maxDepth: 64, maxNodes: 2048, maxItems: 128, maxSymbols: 128,
  maxDigits: 256, maxJsonLength: 262144,
});
const MATHEMATICAL_UNARY_FUNCTIONS = Object.freeze([
  "sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh",
  "floor", "sinc", "sign", "asinh", "acosh", "sqrt", "abs", "exp", "ln", "log10", "log2", ...NATIVE_SPECIAL_FUNCTIONS,
] as const);
export type MathematicalFunction = typeof MATHEMATICAL_UNARY_FUNCTIONS[number];
export type MathematicalCallName=MathematicalFunction|NativeBinarySpecialFunction;
export const MATHEMATICAL_FUNCTIONS=Object.freeze([...MATHEMATICAL_UNARY_FUNCTIONS,...NATIVE_BINARY_SPECIAL_FUNCTIONS] as const);
export const mathematicalCallArity=(name:string)=>isNativeBinarySpecialFunction(name)?2:1;
export type MathematicalLiteral =
  | Readonly<{ kind: "integer"; value: string }>
  | Readonly<{ kind: "rational"; numerator: string; denominator: string }>
  | Readonly<{ kind: "decimal"; value: string }>;
export type MathematicalNode =
  | MathematicalLiteral
  | Readonly<{ kind: "constant"; name: "pi" | "e" | "i" }>
  | Readonly<{ kind: "symbol"; id: string }>
  | Readonly<{ kind: "add" | "multiply" | "list"; args: readonly MathematicalNode[] }>
  | Readonly<{ kind: "negate"; operand: MathematicalNode }>
  | Readonly<{ kind: "divide"; numerator: MathematicalNode; denominator: MathematicalNode }>
  | Readonly<{ kind: "power"; base: MathematicalNode; exponent: MathematicalNode }>
  | Readonly<{ kind: "call"; name: MathematicalCallName; args: readonly [MathematicalNode]|readonly [MathematicalNode,MathematicalNode] }>
  | Readonly<{ kind: "equation"; left: MathematicalNode; right: MathematicalNode }>;
export type MathematicalSymbol = Readonly<{ id: string; name: string }>;
export type MathematicalAst = Readonly<{
  schemaVersion: typeof MATHEMATICAL_AST_VERSION;
  /** Free symbols only; IDs are local to this payload, never backend variable names. */
  symbols: readonly MathematicalSymbol[];
  root: MathematicalNode;
}>;
export type MathematicalOperation =
  | Readonly<{ type: "math.symbolic.differentiate"; payload: Readonly<{ expression: MathematicalAst; variableId: string }> }>
  | Readonly<{ type: "math.symbolic.simplify"; payload: Readonly<{ expression: MathematicalAst }> }>
  | Readonly<{ type: "math.numeric.evaluate"; payload: Readonly<{
      expression: MathematicalAst; bindings: readonly Readonly<{ symbolId: string; value: MathematicalLiteral }>[];
    }> }>;

const invalid = (message: string): never => { throw new TypeError(message); };
const identifier = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const integerPattern = /^(?:0|-?[1-9][0-9]*)$/;
const decimalPattern = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]*[1-9])?$/;
const functionNames = new Set<string>(MATHEMATICAL_FUNCTIONS);

/** Read data descriptors, rejecting extra fields, getters, custom prototypes and symbols. */
function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return invalid("Expected a JSON record");
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return invalid("Expected plain JSON record");
  const result: Record<string, unknown> = Object.create(null);
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string") return invalid("Unexpected symbol key");
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !descriptor.enumerable || !("value" in descriptor)) return invalid("Expected enumerable data field");
    result[key] = descriptor.value;
  }
  return result;
}
function fields(value: Record<string, unknown>, expected: readonly string[]): void {
  if (Object.keys(value).length !== expected.length ||
      expected.some(key => !Object.prototype.hasOwnProperty.call(value, key))) invalid("Unexpected or missing fields");
}
function array(value: unknown, min: number, max: number): unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype || value.length < min || value.length > max)
    return invalid("Invalid array length or prototype");
  if (Reflect.ownKeys(value).length !== value.length + 1) return invalid("Expected dense JSON array");
  const copy: unknown[] = [];
  for (let i = 0; i < value.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(i));
    if (!descriptor || !descriptor.enumerable || !("value" in descriptor)) return invalid("Invalid array element");
    copy.push(descriptor.value);
  }
  return copy;
}
function name(value: unknown): string {
  return typeof value === "string" && identifier.exec(value)?.[0] === value ? value : invalid("Invalid symbol identifier or name");
}
function digits(value: unknown, pattern: RegExp): string {
  if (typeof value !== "string" || value.length > MATHEMATICAL_AST_LIMITS.maxDigits + 2 ||
      pattern.exec(value)?.[0] !== value || value === "-0" || value.replace(/[-.]/g, "").length > MATHEMATICAL_AST_LIMITS.maxDigits)
    return invalid("Invalid canonical numeric literal");
  return value;
}
function literal(value: Record<string, unknown>): MathematicalLiteral {
  switch (value.kind) {
    case "integer":
      fields(value, ["kind", "value"]);
      return Object.freeze({ kind: "integer", value: digits(value.value, integerPattern) });
    case "decimal":
      fields(value, ["kind", "value"]);
      return Object.freeze({ kind: "decimal", value: digits(value.value, decimalPattern) });
    case "rational": {
      fields(value, ["kind", "numerator", "denominator"]);
      const numerator = digits(value.numerator, integerPattern);
      const denominator = digits(value.denominator, /^[1-9][0-9]*$/);
      if (euclideanBigIntGcd(BigInt(numerator), BigInt(denominator)) !== 1n) return invalid("Rational must be reduced");
      return Object.freeze({ kind: "rational", numerator, denominator });
    }
    default: return invalid("Expected mathematical literal");
  }
}

function boundedCanonical(value: unknown): string {
  const serialized = canonicalJsonStringify(value);
  if (serialized.length > MATHEMATICAL_AST_LIMITS.maxJsonLength) return invalid("Mathematical payload exceeds size limit");
  return serialized;
}

/** Validate, copy and deeply freeze untrusted decoded JSON; no algebraic rewriting. */
export function validateMathematicalAst(input: unknown): MathematicalAst {
  const envelope = record(input);
  fields(envelope, ["schemaVersion", "symbols", "root"]);
  if (envelope.schemaVersion !== MATHEMATICAL_AST_VERSION) return invalid("Unsupported mathematical AST version");
  const ids = new Set<string>();
  const names = new Set<string>();
  const symbols = array(envelope.symbols, 0, MATHEMATICAL_AST_LIMITS.maxSymbols).map(raw => {
    const item = record(raw);
    fields(item, ["id", "name"]);
    const id = name(item.id);
    const displayName = name(item.name);
    if (ids.has(id) || names.has(displayName)) return invalid("Duplicate free symbol");
    ids.add(id); names.add(displayName);
    return Object.freeze({ id, name: displayName });
  });
  // Symbol declaration order has no meaning in this free-symbol schema.
  symbols.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  let count = 0;
  const ancestors = new Set<object>();
  function visit(raw: unknown, depth: number): MathematicalNode {
    if (depth > MATHEMATICAL_AST_LIMITS.maxDepth || ++count > MATHEMATICAL_AST_LIMITS.maxNodes)
      return invalid("Mathematical AST exceeds depth or node budget");
    const node = record(raw);
    const object = raw as object;
    if (ancestors.has(object)) return invalid("Circular mathematical AST");
    ancestors.add(object);
    try {
      const child = (entry: unknown) => visit(entry, depth + 1);
      const kind = node.kind;
      switch (kind) {
        case "integer": case "decimal": case "rational": return literal(node);
        case "constant":
          fields(node, ["kind", "name"]);
          if (node.name !== "pi" && node.name !== "e" && node.name !== "i") return invalid("Unknown mathematical constant");
          return Object.freeze({ kind, name: node.name });
        case "symbol": {
          fields(node, ["kind", "id"]);
          const id = name(node.id);
          if (!ids.has(id)) return invalid("Undeclared symbol");
          return Object.freeze({ kind, id });
        }
        case "add": case "multiply": case "list":
          fields(node, ["kind", "args"]);
          return Object.freeze({ kind, args: Object.freeze(array(node.args, kind === "list" ? 0 : 2,
            MATHEMATICAL_AST_LIMITS.maxItems).map(child)) });
        case "negate":
          fields(node, ["kind", "operand"]);
          return Object.freeze({ kind, operand: child(node.operand) });
        case "divide":
          fields(node, ["kind", "numerator", "denominator"]);
          return Object.freeze({ kind, numerator: child(node.numerator), denominator: child(node.denominator) });
        case "power":
          fields(node, ["kind", "base", "exponent"]);
          return Object.freeze({ kind, base: child(node.base), exponent: child(node.exponent) });
        case "equation":
          fields(node, ["kind", "left", "right"]);
          return Object.freeze({ kind, left: child(node.left), right: child(node.right) });
        case "call": {
          fields(node, ["kind", "name", "args"]);
          if (typeof node.name !== "string" || !functionNames.has(node.name)) return invalid("Unknown mathematical function");
          const arity=mathematicalCallArity(node.name),args=array(node.args,arity,arity);
          const children:readonly [MathematicalNode]|readonly [MathematicalNode,MathematicalNode]=arity===2?[child(args[0]),child(args[1])]:[child(args[0])];
          return Object.freeze({kind,name:node.name as MathematicalCallName,args:Object.freeze(children)});
        }
        default: return invalid("Unknown mathematical node");
      }
    } finally { ancestors.delete(object); }
  }
  const ast = Object.freeze({ schemaVersion: MATHEMATICAL_AST_VERSION, symbols: Object.freeze(symbols), root: visit(envelope.root, 1) });
  boundedCanonical(ast);
  return ast;
}

export function serializeMathematicalAst(input: unknown): string {
  return boundedCanonical(validateMathematicalAst(input));
}
export function parseMathematicalAst(text: string): MathematicalAst {
  if (typeof text !== "string" || text.length > MATHEMATICAL_AST_LIMITS.maxJsonLength) return invalid("Mathematical AST exceeds input limit");
  return validateMathematicalAst(JSON.parse(text));
}
export function hashMathematicalAst(input: unknown): ReturnType<typeof structuralHash> {
  return structuralHash(validateMathematicalAst(input));
}

/** Contract candidates only; successful validation does not mean an operation is implemented or supported. */
export function validateMathematicalOperation(input: unknown): MathematicalOperation {
  const operation = record(input);
  fields(operation, ["type", "payload"]);
  const payload = record(operation.payload);
  const type = operation.type;
  switch (type) {
    case "math.symbolic.differentiate": {
      fields(payload, ["expression", "variableId"]);
      const expression = validateMathematicalAst(payload.expression);
      const variableId = name(payload.variableId);
      if (!expression.symbols.some(symbol => symbol.id === variableId)) return invalid("Unknown differentiation variable");
      const result = Object.freeze({ type, payload: Object.freeze({ expression, variableId }) });
      boundedCanonical(result);
      return result;
    }
    case "math.symbolic.simplify": {
      fields(payload, ["expression"]);
      const result = Object.freeze({ type, payload: Object.freeze({ expression: validateMathematicalAst(payload.expression) }) });
      boundedCanonical(result);
      return result;
    }
    case "math.numeric.evaluate": {
      fields(payload, ["expression", "bindings"]);
      const expression = validateMathematicalAst(payload.expression);
      const ids = new Set(expression.symbols.map(symbol => symbol.id));
      const bindings = array(payload.bindings, ids.size, ids.size).map(raw => {
        const item = record(raw);
        fields(item, ["symbolId", "value"]);
        const symbolId = name(item.symbolId);
        if (!ids.delete(symbolId)) return invalid("Unknown or duplicate binding");
        return Object.freeze({ symbolId, value: literal(record(item.value)) });
      });
      bindings.sort((a, b) => a.symbolId < b.symbolId ? -1 : a.symbolId > b.symbolId ? 1 : 0);
      const result = Object.freeze({ type, payload: Object.freeze({ expression, bindings: Object.freeze(bindings) }) });
      boundedCanonical(result);
      return result;
    }
    default: return invalid("Unknown mathematical operation");
  }
}
