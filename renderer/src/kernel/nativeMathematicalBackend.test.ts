import { describe, it, expect } from "vitest";
import {
  canonicalJsonByteLength, createScientificJobRequest, createStableDocumentId, structuralHash,
  NATIVE_MATHEMATICAL_BACKEND_ID, NATIVE_MATHEMATICAL_OPERATIONS, SCIENTIFIC_CAPABILITY_REGISTRY, ARCHITECTURE_PROJECTION,
  executeNativeMathematicalOperation, validateNativeMathematicalResult,
  differentiateMathematicalExpression, simplifyMathematicalExpression, evaluateMathematicalNumericExpression,
  type MathematicalAst, type MathematicalNode, type MathematicalOperation, type CanonicalJsonValue,
  type ScientificJobRequest, type ScientificSourceGeneration,
} from "@math3d/core";
import {
  createNativeMathematicalBackend, createNativeMathematicalExecution, publishNativeMathematicalJob, createExecutionService,
  createScientificExecutionBroker, createInMemoryArtifactRegistry,
  type ScientificExecutionBackend, type ScientificJobRuntime,
} from "@math3d/kernel";

import { buildArchitectureBackendMatrix } from "../components/architectureBackendMatrixModel";

const integer = (value: number): MathematicalNode => ({ kind: "integer", value: String(value) });
const x: MathematicalNode = { kind: "symbol", id: "x" };
const ast = (root: MathematicalNode, withX = false): MathematicalAst => ({
  schemaVersion: 1, symbols: withX ? [{ id: "x", name: "x" }] : [], root,
});
const diff: MathematicalOperation = { type: "math.symbolic.differentiate",
  payload: { expression: ast({ kind: "power", base: x, exponent: integer(2) }, true), variableId: "x" } };
const simplify: MathematicalOperation = { type: "math.symbolic.simplify",
  payload: { expression: ast({ kind: "add", args: [integer(1), integer(2)] }) } };
const numeric: MathematicalOperation = { type: "math.numeric.evaluate",
  payload: { expression: ast({ kind: "add", args: [x, integer(2)] }, true),
    bindings: [{ symbolId: "x", value: { kind: "rational", numerator: "1", denominator: "2" } }] } };

const source = (generation = 1): ScientificSourceGeneration => ({
  documentId: createStableDocumentId("native-math", { fixture: "e01" }),
  revision: generation, generation, structuralHash: structuralHash({ generation }),
});

class ManualRuntime implements ScientificJobRuntime {
  time = 1_000;
  now = () => this.time;
  // Intentionally paused timer delivery: a synchronous transport may cross the
  // deadline before the event loop can dispatch its timer.
  schedule = (_callback: () => void, _delayMs: number): unknown => 1;
  clear = (_handle: unknown): void => {};
}
const fixture = (wrap?: (backend: ScientificExecutionBackend, state: {
  runtime: ManualRuntime; change: () => void;
}) => ScientificExecutionBackend) => {
  let current = source();
  const resolveSource = () => current;
  const runtime = new ManualRuntime();
  const change = () => { current = source(2); };
  const native = createNativeMathematicalBackend({ resolveSource, runtime });
  const backend = wrap ? wrap(native, { runtime, change }) : native;
  const broker = createScientificExecutionBroker({ backends: [backend], resolveSource, runtime });
  const execution = createExecutionService(broker);
  const artifacts = createInMemoryArtifactRegistry({ resolveSource });
  const request = (operation: MathematicalOperation = diff, limits: Partial<ScientificJobRequest["limits"]> = {},
    jobId = "job:e01") => createScientificJobRequest({
    jobId, source: source(), operation,
    limits: { deadlineAt: 2_000, maxInputBytes: 32768, maxOutputBytes: 262144,
      maxMemoryBytes: 8388608, maxWorkUnits: operation.type === "math.numeric.evaluate" ? 4096 : 8192, ...limits },
  });
  const publish = (job: ScientificJobRequest) => publishNativeMathematicalJob({
    execution, request: job, artifacts, resolveSource, ownerId: "e01-fixture", now: runtime.now,
  });
  return { runtime, broker, execution, artifacts, native, request, publish, change };
};

describe("MK-E01 native mathematical broker", () => {
  it("exposes exactly the bounded portable operations through the same scientific registry and F08", async () => {
    const f = fixture();
    const common = createNativeMathematicalExecution({ resolveSource: () => source(), runtime: f.runtime });
    const discover = await common.execution.discoverCapabilities();
    for (const definition of NATIVE_MATHEMATICAL_OPERATIONS) {
      expect(SCIENTIFIC_CAPABILITY_REGISTRY.getOperation(definition.id)).toMatchObject({
        implementationId: "math3d." + definition.id, method: definition.method,
      });
      const entry = discover.find(e => e.operation.id === definition.id);
      expect(entry?.operation).toMatchObject({ canonicalOwner: "math3d-js", legacyRequestKinds: [] });
      expect(entry?.availableBackends).toMatchObject([{
        backendId: NATIVE_MATHEMATICAL_BACKEND_ID, backendVersion: "1", transport: "in-process",
        supportsCancellation: false, operations: expect.arrayContaining([expect.objectContaining({
          operationType: definition.id, maxInputBytes: definition.maxInputBytes,
          maxOutputBytes: definition.maxOutputBytes, maxMemoryBytes: definition.maxMemoryBytes,
          maxWorkUnits: definition.maxWorkUnits, retrySafety: "never",
        })]),
      }]);
    }
    expect(f.native.cancel).toBeUndefined();
  });

  it("shows a real native discovery receipt in the architecture matrix, not an inferred live route", async () => {
    const f = fixture();
    const entry = ARCHITECTURE_PROJECTION.entries.find(e => e.id === "implementation.math.symbolic.differentiate")!;
    const filter = { environment: "all", module: "all", method: "all", query: "" } as const;
    expect(buildArchitectureBackendMatrix(filter, null, 1000, [entry])[0]?.cells[0])
      .toMatchObject({ provider: "native", declaration: "registered", observation: "unknown" });
    const backends = await f.broker.discoverCapabilities();
    expect(buildArchitectureBackendMatrix(filter, { checkedAt: 1000, environment: "browser", backends, failures: [] },
      1000, [entry])[0]?.cells[0]).toMatchObject({ provider: "native", declaration: "registered",
      observation: "advertised", advertisedOperationIds: [diff.type] });
  });

  it("publishes the same typed derivative as the actual direct native algorithm, with one F06/F07 result", async () => {
    const f = fixture();
    const direct = differentiateMathematicalExpression(diff.payload.expression, "x", { maxWork: 8192, maxTraceChars: 65536 });
    const job = f.request();
    const published = await f.publish(job);
    expect(published.publication).toBe("published");
    expect(published.output).toMatchObject({ status: direct.status, value: direct.derivative, conditions: direct.conditions });
    expect(published.output).toEqual(executeNativeMathematicalOperation(diff, 8192));
    expect(published.result).toMatchObject({ status: "recognized", provenance: {
      source: job.source, engine: { name: NATIVE_MATHEMATICAL_BACKEND_ID, version: "1" },
      operation: { type: diff.type, algorithm: "bounded-real-derivative" },
    } });
    const handle = published.result!.artifacts[0]!;
    const receipt = f.artifacts.resolve(handle, job.source);
    expect(receipt.ok).toBe(true);
    if (!receipt.ok) throw new Error("Missing authoritative artifact.");
    expect(JSON.parse(new TextDecoder().decode(receipt.bytes))).toMatchObject({
      operation: diff, output: published.output, backend: { backendId: NATIVE_MATHEMATICAL_BACKEND_ID },
      attempts: [{ outcome: "succeeded", attempt: 1 }],
    });
    expect(f.artifacts.listMetadata()).toHaveLength(1);
    const replay = await f.publish(job);
    expect(replay.result?.artifacts).toEqual(published.result?.artifacts);
    expect(f.artifacts.listMetadata()).toHaveLength(1);
    f.change();
    expect(f.artifacts.resolve(handle, job.source)).toMatchObject({ ok: false, reason: "stale-source" });
  });

  it("keeps exact simplification and binary64 numerical results distinct", async () => {
    const f = fixture();
    const s = await f.publish(f.request(simplify, {}, "job:simplify"));
    const directS = simplifyMathematicalExpression(simplify.payload.expression,
      { budget: { maxWork: 8192, maxStoredChars: 65536 } });
    expect(s.output).toMatchObject({ status: "fixed-point", value: directS.expression });
    expect(s.result?.status).toBe("exact");
    const n = await f.publish(f.request(numeric, {}, "job:evaluate"));
    const directN = evaluateMathematicalNumericExpression(numeric.payload.expression, { x: 0.5 }, { domain: "real" }, { maxOperations: 4096 });
    expect(n.output).toMatchObject({ status: "value", value: directN.value, precision: "binary64", exact: false });
    expect(n.result).toMatchObject({ status: "numerical", provenance: { numericContext: { precision: { binaryBits: 53 } } } });
  });

  it("rejects unknown capability and excessive admission limits without invoking the transport", async () => {
    let calls = 0;
    const f = fixture(b => ({ ...b, execute: job => { calls++; return b.execute(job); } }));
    const unknown = createScientificJobRequest({ ...f.request(), operation: { type: "math.unknown", payload: {} } });
    expect(await f.broker.submit(unknown)).toMatchObject({ ok: false, code: "capability-unavailable", attempts: [] });
    for (const limits of [{ maxWorkUnits: 8193 }, { maxOutputBytes: 262145 }, { maxMemoryBytes: 8388609 }])
      expect(await f.broker.submit(f.request(diff, limits))).toMatchObject({ ok: false, code: "capability-unavailable", attempts: [] });
    const huge = createScientificJobRequest({ ...f.request(diff, { maxInputBytes: 65536 }), operation: {
      type: diff.type, payload: { padding: "x".repeat(32769) },
    } });
    expect(await f.broker.submit(huge)).toMatchObject({ ok: false, code: "capability-unavailable", attempts: [] });
    expect(calls).toBe(0);
    expect(f.artifacts.listMetadata()).toEqual([]);
  });

  it("does not attach incomplete work, insufficient memory/output, or invalid-domain values", async () => {
    const f = fixture();
    const limited = await f.publish(f.request(diff, { maxWorkUnits: 1 }, "job:work"));
    expect(limited).toMatchObject({ publication: "incomplete", output: { status: "limit", value: null }, result: null });
    const mem = await f.publish(f.request(diff, { maxMemoryBytes: 1 }, "job:mem"));
    expect(mem).toMatchObject({ publication: "failed", broker: { scientificFailure: { code: "memory-limit-exceeded" } }, result: null });
    const small = await f.publish(f.request(diff, { maxOutputBytes: 1 }, "job:output"));
    expect(small.publication).toBe("failed");
    const invalid: MathematicalOperation = { type: "math.numeric.evaluate",
      payload: { expression: ast({ kind: "call", name: "ln", args: [integer(-1)] }), bindings: [] } };
    expect(await f.publish(f.request(invalid, {}, "job:domain"))).toMatchObject({
      publication: "incomplete", output: { status: "invalid", value: null }, result: null,
    });
    expect(f.artifacts.listMetadata()).toEqual([]);
  });

  it("rejects malformed typed output even with accurate F05 identity and byte count", async () => {
    const f = fixture(b => ({ ...b, execute: async job => {
      const result = await b.execute(job);
      if (!result.ok) return result;
      const output = { ...result.output as object, value: { wrong: true } } as CanonicalJsonValue;
      return { ...result, output, outputBytes: canonicalJsonByteLength(output) };
    } }));
    expect(await f.publish(f.request())).toMatchObject({ publication: "invalid-result", result: null });
    expect(f.artifacts.listMetadata()).toEqual([]);
    const value = executeNativeMathematicalOperation(diff, 8192);
    let getterCalled = false;
    const conditions = Object.defineProperty([], "0", { enumerable: true, get() { getterCalled = true; return {}; } });
    expect(() => validateNativeMathematicalResult({ ...value, conditions }, diff, 8192)).toThrow();
    expect(getterCalled).toBe(false);
  });

  it("suppresses cancellation, stale results and a synchronous completion beyond the absolute deadline", async () => {
    const cancelled = fixture();
    const job = cancelled.request();
    const pending = cancelled.publish(job);
    expect(cancelled.execution.cancel(job.jobId)).toBe(true);
    expect(await pending).toMatchObject({ publication: "failed", broker: { code: "cancelled" }, result: null });
    expect(cancelled.artifacts.listMetadata()).toEqual([]);

    const stale = fixture((b, state) => ({ ...b, execute: async job => {
      const result = await b.execute(job); state.change(); return result;
    } }));
    expect(await stale.publish(stale.request())).toMatchObject({ publication: "failed", broker: { code: "stale-source" }, result: null });
    expect(stale.artifacts.listMetadata()).toEqual([]);

    const late = fixture((b, state) => ({ ...b, execute: async job => {
      const result = await b.execute(job); state.runtime.time = job.limits.deadlineAt; return result;
    } }));
    expect(await late.publish(late.request())).toMatchObject({ publication: "failed", broker: { code: "deadline-exceeded" }, result: null });
    expect(late.artifacts.listMetadata()).toEqual([]);
  });
});

describe("MK-N03 publication", () => {
  it("labels an open exclusion and withholds an undefined quotient", async () => {
    const f = fixture();
    const quotient = (denominator: MathematicalNode): MathematicalOperation => ({
      type: "math.symbolic.simplify", payload: {expression: ast({kind:"divide",numerator:x,denominator},true)}
    });
    expect(await f.publish(f.request(quotient(x),{}, "job:hole"))).toMatchObject({
      publication:"published",result:{status:"recognized"},output:{definedness:{status:"conditional"}}
    });
    expect(await f.publish(f.request(quotient(integer(0)),{}, "job:undefined"))).toMatchObject({
      publication:"incomplete",result:null,output:{value:null,definedness:{status:"undefined"}}
    });
  });
});
