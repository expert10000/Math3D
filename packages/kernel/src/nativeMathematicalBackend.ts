import {
  NATIVE_MATHEMATICAL_BACKEND_ID, NATIVE_MATHEMATICAL_BACKEND_VERSION, NATIVE_MATHEMATICAL_OPERATIONS,
  NATIVE_MATHEMATICAL_TRACE_LIMIT, executeNativeMathematicalOperation, getNativeMathematicalOperation,
  validateNativeMathematicalResult, nativeMathematicalResultIsComplete, prepareNativeMathematicalOperation,
  canonicalJsonByteLength, canonicalJsonStringify, structuralHash, matchesScientificSourceGeneration,
  normalizeScientificJobRequest, createAnalysisResultFromScientificJob,
  type CanonicalJsonValue, type ScientificJobRequest, type ScientificJobFailure, type ScientificJobFailureCode,
  type ScientificSourceGeneration, type StableDocumentId, type NativeMathematicalResult,
  type AnalysisArtifactHandle, type AnalysisResultEnvelope,
} from "@math3d/core";
import { createInProcessScientificJobService, type ScientificJobRuntime } from "./scientificJobService";
import { createScientificExecutionBroker, type ScientificExecutionBackend, type ScientificOperationCapability, type ScientificBrokerOutcome } from "./scientificExecutionBroker";
import { createExecutionService, type ExecutionService } from "./executionService";
import type { InMemoryArtifactRegistry } from "./artifactRegistry";

export const NATIVE_MATHEMATICAL_ARTIFACT_ENCODING = "math3d.native-mathematical-result.v1.json.utf8";
type ResolveSource = (documentId: StableDocumentId) => ScientificSourceGeneration | null;

const capabilities: readonly ScientificOperationCapability[] = Object.freeze(NATIVE_MATHEMATICAL_OPERATIONS.map(operation =>
  Object.freeze({ operationType: operation.id, retrySafety: "never" as const,
    maxInputBytes: operation.maxInputBytes, maxOutputBytes: operation.maxOutputBytes,
    maxMemoryBytes: operation.maxMemoryBytes, maxWorkUnits: operation.maxWorkUnits })));

const failure = (request: ScientificJobRequest, code: ScientificJobFailureCode, message: string): ScientificJobFailure => ({
  ok: false, schemaVersion: 1, jobId: request.jobId, operationType: request.operation.type,
  source: request.source, code, message,
});

/** Register the real bounded native algorithms with F05/F08, not a second broker.
 * Native calls are synchronous: cancellation/deadlines suppress publication, but
 * cooperative interruption of an already running call is deliberately not advertised.
 */
export function createNativeMathematicalBackend(options: { resolveSource: ResolveSource;
  runtime?: ScientificJobRuntime }): ScientificExecutionBackend {
  const service = createInProcessScientificJobService({
    resolveSource: options.resolveSource, runtime: options.runtime,
    adapters: NATIVE_MATHEMATICAL_OPERATIONS.map(definition => ({
      operationType: definition.id,
      execute: (input, context) => {
        context.checkpoint();
        const traceLimit = Math.min(input.limits.maxOutputBytes, NATIVE_MATHEMATICAL_TRACE_LIMIT);
        const inputBytes = canonicalJsonByteLength(input.payload);
        // Conservative managed-byte reservation for the bounded JSON/AST/trace profile,
        // not an operating-system heap measurement or a claim of worker isolation.
        const reservation = 256 * 1024 + 8 * (inputBytes + traceLimit + input.limits.maxOutputBytes);
        context.reserveMemory(reservation);
        try {
          const result = executeNativeMathematicalOperation({ type: definition.id, payload: input.payload },
            input.limits.maxWorkUnits, traceLimit);
          if (result.work > 0) context.consumeWork(result.work);
          context.checkpoint();
          return result as unknown as CanonicalJsonValue;
        } finally { context.releaseMemory(reservation); }
      },
    })),
  });
  return Object.freeze({
    backendId: NATIVE_MATHEMATICAL_BACKEND_ID, backendVersion: NATIVE_MATHEMATICAL_BACKEND_VERSION,
    transport: "in-process" as const, priority: 100, supportsCancellation: false,
    discover: () => ({ available: true, operations: capabilities }),
    execute: (request: ScientificJobRequest) => {
      const definition = getNativeMathematicalOperation(request.operation.type);
      if (!definition) return service.submit(request);
      if (request.resources?.length) return failure(request, "invalid-request", "Native v1 operations accept only inline portable mathematical input.");
      if (canonicalJsonByteLength(request.operation.payload) > definition.maxInputBytes)
        return failure(request, "input-limit-exceeded", "Native input exceeds the bounded in-process capability.");
      if (request.limits.maxOutputBytes > definition.maxOutputBytes)
        return failure(request, "output-limit-exceeded", "Requested output limit exceeds the bounded in-process capability.");
      if (request.limits.maxMemoryBytes > definition.maxMemoryBytes)
        return failure(request, "memory-limit-exceeded", "Requested memory limit exceeds the bounded in-process capability.");
      if (request.limits.maxWorkUnits > definition.maxWorkUnits)
        return failure(request, "work-limit-exceeded", "Requested work limit exceeds the bounded in-process capability.");
      return service.submit(request);
    },
  });
}

/** Common domain composition; callers supply the authoritative source resolver
 * and may register other reviewed providers on the same F08 broker. Discovery
 * and submission use the same backend instance. No domain-specific job queue. */
export function createNativeMathematicalExecution(options: {
  resolveSource: ResolveSource; runtime?: ScientificJobRuntime;
  additionalBackends?: readonly ScientificExecutionBackend[];
}) {
  const backend = createNativeMathematicalBackend(options);
  const broker = createScientificExecutionBroker({ resolveSource: options.resolveSource,
    runtime: options.runtime, backends: [backend, ...(options.additionalBackends ?? [])] });
  return Object.freeze({ backend, broker, execution: createExecutionService(broker) });
}

export type NativeMathematicalPublication = Readonly<{
  broker: ScientificBrokerOutcome;
  publication: "published" | "failed" | "incomplete" | "invalid-result" | "stale-source" | "deadline-exceeded";
  result: AnalysisResultEnvelope | null;
  output: NativeMathematicalResult | null;
}>;

/**
 * Feature-facing native entry: submit through the existing execution service and
 * attach only a validated, complete current result through F06/F07. The artifact
 * contains the exact typed request payload, output and actual provider receipt.
 * It is not a new job queue or durable project store.
 */
export async function publishNativeMathematicalJob(options: {
  execution: ExecutionService; request: ScientificJobRequest; artifacts: InMemoryArtifactRegistry;
  resolveSource: ResolveSource; ownerId: string; now?: () => number;
}): Promise<NativeMathematicalPublication> {
  const normalized = normalizeScientificJobRequest(options.request);
  if (!normalized.ok) throw new TypeError(normalized.errors.join(" "));
  const request = normalized.value;
  const operation = prepareNativeMathematicalOperation(request.operation).request;
  const definition = getNativeMathematicalOperation(operation.type)!;
  const now = options.now ?? Date.now;
  const started = now();
  const broker = await options.execution.submit(request, {
    preferredBackendIds: [NATIVE_MATHEMATICAL_BACKEND_ID], allowFallback: false,
  });
  const refused = (publication: Exclude<NativeMathematicalPublication["publication"], "published">,
    output: NativeMathematicalResult | null = null): NativeMathematicalPublication =>
    ({ broker, publication, result: null, output });
  if (!broker.ok) return refused("failed");
  let output: NativeMathematicalResult;
  try {
    if (broker.backend.backendId !== NATIVE_MATHEMATICAL_BACKEND_ID ||
        broker.backend.backendVersion !== NATIVE_MATHEMATICAL_BACKEND_VERSION ||
        broker.backend.transport !== "in-process") return refused("invalid-result");
    output = validateNativeMathematicalResult(broker.result.output, operation, request.limits.maxWorkUnits);
  } catch { return refused("invalid-result"); }
  if (!nativeMathematicalResultIsComplete(output)) return refused("incomplete", output);
  const currentSource = options.resolveSource(request.source.documentId);
  if (!currentSource || !matchesScientificSourceGeneration(currentSource, request.source)) return refused("stale-source");
  if (now() >= request.limits.deadlineAt) return refused("deadline-exceeded");
  const key = structuralHash({ jobId: request.jobId, source: request.source, inputHash: output.inputHash }).slice(7);
  const artifact: AnalysisArtifactHandle = { artifactId: "native-math:" + key, kind: "other", role: "native-mathematical-result" };
  const numeric = output.operationType === "math.numeric.evaluate";
  const conditional = output.status === "conditional" ||
    output.operationType === "math.symbolic.simplify" && output.definedness.status === "conditional";
  const analysis = createAnalysisResultFromScientificJob({
    resultId: "native-math-result:" + key, status: numeric ? "numerical" : conditional ? "recognized" : "exact",
    jobResult: broker.result, currentSource, algorithm: definition.algorithm, algorithmVersion: NATIVE_MATHEMATICAL_BACKEND_VERSION,
    parameters: { inputHash: output.inputHash, operationContractVersion: 1 },
    engine: { name: broker.backend.backendId, version: broker.backend.backendVersion },
    ...(numeric ? { numericContext: { precision: { binaryBits: 53 } } } : {}),
    elapsedMs: Math.max(0, now() - started), summary: { nativeStatus: output.status, inputHash: output.inputHash, work: output.work },
    warnings: conditional ? ["Conditional symbolic result; inspect the retained domain obligations."] : [],
    artifacts: [artifact],
  });
  const bytes = new TextEncoder().encode(canonicalJsonStringify({
    schemaVersion: 1, operation, output, backend: broker.backend, attempts: broker.attempts,
  }));
  // F07 checks exact current source and ownership again, including publication.
  if (now() >= request.limits.deadlineAt) return refused("deadline-exceeded");
  try {
    options.artifacts.declare({ handle: artifact, source: request.source, ownerId: options.ownerId,
      encoding: NATIVE_MATHEMATICAL_ARTIFACT_ENCODING });
    if (now() >= request.limits.deadlineAt) return refused("deadline-exceeded");
    const existing = options.artifacts.resolve(artifact, request.source);
    if (existing.ok) {
      // A repeated job identity cannot replace an already authoritative receipt
      // with different bytes. Identical replay reuses the same exact artifact.
      if (existing.bytes.length !== bytes.length || existing.bytes.some((byte, i) => byte !== bytes[i]))
        return refused("invalid-result");
    } else {
      options.artifacts.publish({ artifactId: artifact.artifactId, source: request.source,
        ownerId: options.ownerId, bytes });
    }
    if (!options.artifacts.resolve(artifact, request.source).ok) return refused("stale-source");
  } catch {
    const source = options.resolveSource(request.source.documentId);
    if (!source || !matchesScientificSourceGeneration(source, request.source)) return refused("stale-source");
    return refused("invalid-result");
  }
  return { broker, publication: "published", result: analysis, output };
}

