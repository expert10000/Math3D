import { canonicalJsonByteLength, createStableDocumentId, structuralHash } from "@math3d/core";
import { ScientificExecutionBroker } from "@math3d/kernel";
import { isWolframTorusResult, WOLFRAM_TORUS_INPUT, WOLFRAM_TORUS_OPERATION,
  type WolframTorusBridge, type WolframTorusReply } from "../../../src/shared/wolframTorusContract";

const source = {
  documentId: createStableDocumentId("surface", { example: "scientific-computation-torus", input: WOLFRAM_TORUS_INPUT }),
  revision: 1,
  generation: 1,
  structuralHash: structuralHash({ input: WOLFRAM_TORUS_INPUT, orientation: "outward", convention: "convex-positive" }),
};

const limits = { maxInputBytes: 1024, maxOutputBytes: 96 * 1024, maxMemoryBytes: 512 * 1024 * 1024, maxWorkUnits: 512 };

export function startWolframTorus(bridge: WolframTorusBridge): { result: Promise<WolframTorusReply>; cancel: () => void } {
  const jobId = crypto.randomUUID();
  const broker = new ScientificExecutionBroker({
    resolveSource: id => id === source.documentId ? source : null,
    backends: [{
      backendId: "wolfram",
      backendVersion: "1.0.0",
      transport: "worker",
      priority: 1,
      supportsCancellation: true,
      discover: async () => {
        const state = await bridge.status();
        return state.available ? { available: true, operations: [{ operationType: WOLFRAM_TORUS_OPERATION, retrySafety: "never", ...limits }] }
          : { available: false, operations: [], unavailableReason: state.message };
      },
      execute: async request => {
        const response = await bridge.run(request.jobId);
        const identity = { schemaVersion: 1 as const, jobId: request.jobId, source: request.source, operationType: request.operation.type };
        if (!response.ok) return { ...identity, ok: false, code: "adapter-failed", message: response.message };
        const output = response.result;
        return { ...identity, ok: true, output, outputBytes: canonicalJsonByteLength(output) };
      },
      cancel: id => bridge.cancel(id),
    }],
  });

  const result = broker.submit({
    schemaVersion: 1, jobId, source,
    operation: { type: WOLFRAM_TORUS_OPERATION, payload: WOLFRAM_TORUS_INPUT },
    limits: { ...limits, deadlineAt: Date.now() + 50_000 },
  }, { preferredBackendIds: ["wolfram"], allowFallback: false }).then(async (outcome): Promise<WolframTorusReply> => {
    if (outcome.ok && isWolframTorusResult(outcome.result.output)) return { ok: true, result: outcome.result.output };
    if (outcome.ok) return { ok: false, message: "The reported Wolfram result did not match the torus operation contract." };
    if (outcome.code === "capability-unavailable") return { ok: false, message: (await bridge.status()).message };
    return { ok: false, message: outcome.scientificFailure?.message ?? outcome.message };
  });
  return { result, cancel: () => { broker.cancel(jobId); } };
}
