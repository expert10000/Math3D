import { canonicalJsonByteLength } from "./scientificJobs";
import { canonicalJsonStringify, structuralHash, type StructuralHash } from "./documentIdentity";
import { immutableCanonicalJsonClone } from "./commands";
import { validateMathematicalAst, type MathematicalAst,
  type MathematicalLiteral } from "./mathematicalAst";
import { prepareNativeMathematicalOperation, type MathematicalRequestContext } from "./mathematicalRequestContext";
import { checkMathematicalPredicate, type MathematicalAssumptionContext,
  type MathematicalRuleCondition, type MathematicalPredicate } from "./mathematicalAssumptions";
import { differentiateMathematicalExpression, type MathematicalDerivativeCondition,
  type MathematicalDerivativeOutcome } from "./mathematicalDifferentiation";
import { inspectDefinedness, type MathematicalDefinedness } from "./mathematicalDefinedness";
import { simplifyMathematicalExpression, type MathematicalSimplificationOutcome } from "./mathematicalSimplification";
import { evaluateMathematicalNumericExpression, type MathematicalNumericResult } from "./mathematicalNumericEvaluator";
import { getNativeMathematicalOperation } from "./nativeMathematicalOperationRegistry";

export const NATIVE_MATHEMATICAL_RESULT_VERSION = 1 as const;
export const NATIVE_MATHEMATICAL_TRACE_LIMIT = 64 * 1024;
type Base = Readonly<{ schemaVersion: 1; inputHash: StructuralHash; expressionId: StructuralHash; requestContext: MathematicalRequestContext; work: number }>;
type Diagnostic = Readonly<{ code: string; message: string }>;
export type NativeMathematicalResult =
  | (Base & Readonly<{ operationType: "math.symbolic.differentiate"; status: MathematicalDerivativeOutcome["status"];
      value: MathematicalAst | null; context: MathematicalAssumptionContext;
      conditions: readonly MathematicalDerivativeCondition[]; diagnostics: readonly Diagnostic[] }>)
  | (Base & Readonly<{ operationType: "math.symbolic.simplify"; status: MathematicalSimplificationOutcome["status"];
      value: MathematicalAst | null; context: MathematicalAssumptionContext;
      definedness: MathematicalDefinedness; conditions: readonly MathematicalRuleCondition[] }>)
  | (Base & Readonly<{ operationType: "math.numeric.evaluate"; status: MathematicalNumericResult["status"];
      value: number | null; precision: "binary64"; exact: false; diagnostics: readonly Diagnostic[] }>);

const same = (left: unknown, right: unknown) => canonicalJsonStringify(left) === canonicalJsonStringify(right);
const fail = (message: string): never => { throw new TypeError(message); };
// Check bounded plain data *before* serialization. In particular a sparse or
// accessor-backed array must not execute a getter through Array.map/JSON encoding.
function assertBoundedResultData(input: unknown): void {
  let nodes = 0, chars = 0;
  const active = new Set<object>();
  function visit(value: unknown, depth: number): void {
    if (++nodes > 32768 || depth > 80) fail("Result exceeds structural bounds.");
    if (typeof value === "string") {
      chars += value.length;
      if (chars > 256 * 1024) fail("Result exceeds text bounds.");
      return;
    }
    if (value === null || typeof value === "boolean" ||
        (typeof value === "number" && Number.isFinite(value))) return;
    if (!value || typeof value !== "object" || active.has(value)) return fail("Expected acyclic result data.");
    const list = Array.isArray(value);
    if (list ? Object.getPrototypeOf(value) !== Array.prototype :
        ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return fail("Invalid result prototype.");
    const keys = Reflect.ownKeys(value);
    if (keys.length > 32769 || (list && keys.length !== (value as unknown[]).length + 1))
      return fail("Invalid result collection.");
    active.add(value);
    for (const key of keys) {
      if (list && key === "length") continue;
      if (typeof key !== "string" || (list && !/^(0|[1-9][0-9]*)$/.test(key)))
        return fail("Invalid result key.");
      chars += key.length;
      if (chars > 256 * 1024) return fail("Result exceeds text bounds.");
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !descriptor.enumerable || !("value" in descriptor)) return fail("Expected result data property.");
      visit(descriptor.value, depth + 1);
    }
    active.delete(value);
  }
  visit(input, 0);
}
const record = (input: unknown, fields: readonly string[]): Record<string, unknown> => {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(input))) return fail("Expected result record.");
  const own = Object.keys(input);
  if (own.length !== fields.length || fields.some(key => !own.includes(key))) return fail("Unexpected result fields.");
  return input as Record<string, unknown>;
};
const integer = (value: unknown, minimum: number, maximum: number): value is number =>
  Number.isSafeInteger(value) && (value as number) >= minimum && (value as number) <= maximum;
const oneOf = (value: unknown, options: readonly string[]) => typeof value === "string" && options.includes(value);
const array = (value: unknown, maximum: number): unknown[] => {
  if (!Array.isArray(value) || value.length > maximum) return fail("Invalid bounded result array.");
  return value;
};
const string = (value: unknown, maximum: number): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= maximum;
const diagnostics = (input: unknown) => array(input, 2048).map(raw => {
  const d = record(raw, ["code", "message"]);
  if (!string(d.code, 80) || !string(d.message, 500)) return fail("Invalid diagnostic.");
  return { code: d.code, message: d.message };
});
const toNumber = (literal: MathematicalLiteral): number =>
  literal.kind === "rational" ? Number(literal.numerator) / Number(literal.denominator) : Number(literal.value);

export function nativeMathematicalResultIsComplete(result: NativeMathematicalResult): boolean {
  return result.value !== null;
}

/**
 * Pure dispatch over the A02 contract candidates. Preserve the actual AST/value,
 * conditional/domain obligations and native status, not a purported complete CAS
 * trace. No host/IPC imports, no raw language execution, no partial value on limits.
 */
export function executeNativeMathematicalOperation(input: unknown, maxWorkUnits: number,
  traceLimit = NATIVE_MATHEMATICAL_TRACE_LIMIT): NativeMathematicalResult {
  const {operation, scope, context, request, expressionId} = prepareNativeMathematicalOperation(input);
  const definition = getNativeMathematicalOperation(operation.type)!;
  if (!integer(maxWorkUnits, 1, definition.maxWorkUnits) || !integer(traceLimit, 1, NATIVE_MATHEMATICAL_TRACE_LIMIT))
    return fail("Invalid native operation budget.");
  if (canonicalJsonByteLength(request.payload) > definition.maxInputBytes) return fail("Native input exceeds bounded profile.");
  const base = { schemaVersion: 1 as const, inputHash: structuralHash(request), expressionId, requestContext: context };
  let output: NativeMathematicalResult;
  switch (operation.type) {
    case "math.symbolic.differentiate": {
      const result = differentiateMathematicalExpression(operation.payload.expression, operation.payload.variableId,
        { context: scope, maxWork: maxWorkUnits, maxTraceChars: traceLimit });
      output = { ...base, operationType: operation.type, status: result.status, work: result.work,
        value: result.derivative, context: result.context, conditions: result.conditions,
        diagnostics: result.diagnostics.map(({ code, message }) => ({ code, message })) };
      break;
    }
    case "math.symbolic.simplify": {
      const result = simplifyMathematicalExpression(operation.payload.expression,
        { context: scope, budget: { maxWork: maxWorkUnits, maxStoredChars: traceLimit } });
      // Only a completed fixed-point is published; conditionalCandidate is a
      // preview, not an executed transformation. Preserve proved step obligations.
      output = { ...base, operationType: operation.type, status: result.status, work: result.work,
        value: result.status === "fixed-point" && result.definedness.status !== "undefined" ? result.expression : null,
        context: result.context, definedness: result.definedness,
        conditions: result.steps.flatMap(step => step.conditions) };
      break;
    }
    case "math.numeric.evaluate": {
      const bindings = Object.fromEntries(operation.payload.bindings.map(b => [b.symbolId, toNumber(b.value)]));
      const result = evaluateMathematicalNumericExpression(operation.payload.expression, bindings,
        { domain: "real", assumptions: scope.assumptions }, { maxOperations: maxWorkUnits });
      output = { ...base, operationType: operation.type, status: result.status, work: result.operations,
        value: result.status === "value" && typeof result.value === "number" ? result.value : null,
        precision: "binary64", exact: false, diagnostics: result.status === "value" ? [] :
          [{ code: result.code, message: result.message }] };
      break;
    }
  }
  return validateNativeMathematicalResult(output, request, maxWorkUnits);
}

/** Strict wire/result validation, independent of executing the mathematical algorithm. */
export function validateNativeMathematicalResult(input: unknown, request: unknown,
  maxWorkUnits: number): NativeMathematicalResult {
  const prepared = prepareNativeMathematicalOperation(request);
  const {operation} = prepared;
  const definition = getNativeMathematicalOperation(operation.type)!;
  const shared = ["schemaVersion", "operationType", "inputHash", "requestContext", "expressionId", "work", "status", "value"];
  assertBoundedResultData(input);
  const r = record(input, [...shared, ...(operation.type === "math.numeric.evaluate"
    ? ["precision", "exact", "diagnostics"] : operation.type === "math.symbolic.differentiate"
      ? ["context", "conditions", "diagnostics"] : ["context", "conditions", "definedness"])]);
  if (r.schemaVersion !== 1 || r.operationType !== operation.type || r.inputHash !== structuralHash(prepared.request) ||
      r.expressionId !== prepared.expressionId || !same(r.requestContext, prepared.context) ||
      !integer(maxWorkUnits, 1, definition.maxWorkUnits) || !integer(r.work, 0, maxWorkUnits))
    return fail("Invalid result identity or work budget.");
  if (canonicalJsonByteLength(r) > definition.maxOutputBytes) return fail("Native output exceeds bounded profile.");
  if (operation.type === "math.numeric.evaluate") {
    if (r.precision !== "binary64" || r.exact !== false || !oneOf(r.status, ["value", "invalid", "unsupported", "limit"]) ||
        (r.status === "value" ? typeof r.value !== "number" || !Number.isFinite(r.value) : r.value !== null))
      return fail("Invalid native numerical value or status.");
    const d = diagnostics(r.diagnostics);
    if (r.status === "value" ? d.length !== 0 : d.length !== 1 ||
        !oneOf(d[0]?.code, ["invalid-input", "missing-binding", "non-finite", "domain", "singularity", "assumption", "unsupported", "limit"]))
      return fail("Invalid numerical diagnostic.");
  } else {
    const source = operation.payload.expression;
    const context = prepared.scope;
    if (!same(r.context, context)) return fail("Result assumptions differ from the v1 source scope.");
    const validateValue = () => {
      const ast = validateMathematicalAst(r.value);
      if (!same(ast.symbols, source.symbols)) return fail("Result symbol scope differs from the source.");
    };
    if (operation.type === "math.symbolic.differentiate") {
      if (!oneOf(r.status, ["value", "conditional", "undefined", "nondifferentiable", "unresolved", "unsupported", "limit"]))
        return fail("Invalid derivative status.");
      const complete = r.status === "value" || r.status === "conditional";
      if (complete) validateValue(); else if (r.value !== null) return fail("Incomplete derivative cannot carry a value.");
      let unknown = false;
      for (const raw of array(r.conditions, 4096)) {
        const c = record(raw, ["requirement", "expression", "truth", "role", "order", "path"]);
        if (!oneOf(c.requirement, ["real", "nonzero", "positive", "nonnegative", "unit-interval", "unit-interior"]) ||
            !oneOf(c.truth, ["true", "false", "unknown"]) ||
            !oneOf(c.role, ["required-assumption", "source-domain", "derivative-domain"]) || c.order !== 1 ||
            array(c.path, 64).some(i => !integer(i, 0, 2048))) return fail("Invalid derivative condition.");
        validateMathematicalAst({ ...source, root: c.expression });
        unknown ||= c.truth === "unknown";
        if (complete && c.truth === "false") return fail("Complete derivative has a false condition.");
      }
      if (complete && (r.status === "conditional") !== unknown) return fail("Derivative conditional status disagrees with obligations.");
      const reported = diagnostics(r.diagnostics);
      if (reported.some(d => !oneOf(d.code, ["undefined-source", "nondifferentiable", "unproved-boundary", "unsupported-node", "resource-limit"])))
        return fail("Invalid derivative diagnostic.");
    } else {
      if (!oneOf(r.status, ["fixed-point", "cycle", "step-limit", "work-limit", "size-limit", "storage-limit"]))
        return fail("Invalid simplification status.");
      const definedness = inspectDefinedness(source,context);
      if (!same(r.definedness,definedness)) return fail("Missing or altered source restrictions.");
      if (r.status === "fixed-point" && definedness.status !== "undefined") validateValue(); else if (r.value !== null) return fail("Incomplete simplification cannot carry a value.");
      for (const raw of array(r.conditions, 4096)) {
        const c = record(raw, ["predicate", "role", "truth"]);
        if (!oneOf(c.role, ["required-assumption", "source-domain"]) || c.truth !== "true" ||
            checkMathematicalPredicate(context, c.predicate as MathematicalPredicate) !== "true")
          return fail("Unproved rewrite condition.");
      }
    }
  }
  return immutableCanonicalJsonClone(r) as unknown as NativeMathematicalResult;
}

