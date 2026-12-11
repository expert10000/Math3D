import { canonicalJsonByteLength, createStableDocumentId, structuralHash } from "@math3d/core";
import { ScientificExecutionBroker } from "@math3d/kernel";
import { isWolframTorusResult, WOLFRAM_TORUS_INPUT, WOLFRAM_TORUS_OPERATION,
  WOLFRAM_TORUS_TOLERANCE, type WolframTorusBridge, type WolframTorusReply, type WolframTorusResult } from "../../../src/shared/wolframTorusContract";

const source = {
  documentId: createStableDocumentId("surface", { example: "scientific-computation-torus", input: WOLFRAM_TORUS_INPUT }),
  revision: 1,
  generation: 1,
  structuralHash: structuralHash({ input: WOLFRAM_TORUS_INPUT, orientation: "outward", convention: "convex-positive" }),
};

const limits = { maxInputBytes: 1024, maxOutputBytes: 96 * 1024, maxMemoryBytes: 512 * 1024 * 1024, maxWorkUnits: 512 };

export type WolframTorusRecord = {
  schemaVersion: 1;
  runId: string;
  completedAt: string;
  durationMs: number;
  source: typeof source;
  result: WolframTorusResult;
};

const recordKey = "math3d.scientific-computation.torus-record.v1";

export function loadWolframTorusRecord(): WolframTorusRecord | null {
  try {
    const raw = localStorage.getItem(recordKey);
    if (!raw) return null;
    const record = JSON.parse(raw) as WolframTorusRecord | null;
    if (record?.schemaVersion === 1 && typeof record.runId === "string" && /^[a-f0-9-]{36}$/.test(record.runId) &&
        typeof record.completedAt === "string" && Number.isFinite(Date.parse(record.completedAt)) &&
        Number.isFinite(record.durationMs) && record.durationMs >= 0 &&
        record.source?.structuralHash === source.structuralHash && isWolframTorusResult(record.result)) {
      return { ...record, source };
    }
  } catch {
    // A corrupt or inaccessible browser record must never stop the journey from opening.
  }
  return null;
}

export function storeWolframTorusRecord(record: WolframTorusRecord): boolean {
  try {
    localStorage.setItem(recordKey, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

export function exportWolframTorusRecord(record: WolframTorusRecord, format: "json" | "csv") {
  const { gaussian, mean } = record.result.samples;
  const csv = [
    "ring,v_radians,gaussian_curvature,mean_curvature",
    ...gaussian.map((value, ring) => [ring, 2 * Math.PI * ring / gaussian.length, value, mean[ring]].join(",")),
  ].join("\r\n");
  const contents = format === "csv" ? csv : JSON.stringify({
    ...record,
    conventions: { normal: "outward", convexCurvature: "positive", angleUnit: "radian",
      parameterDomain: { u: "[0, 2pi)", v: "[0, 2pi)", periodic: ["u", "v"] },
      ringSampling: "v = 2*pi*ring/sampleCount" },
    verification: { reference: "Analytic ring torus", absoluteTolerance: WOLFRAM_TORUS_TOLERANCE,
      ringsChecked: gaussian.length, measuresChecked: ["outer", "inner", "total", "area"] },
  }, null, 2);
  const url = URL.createObjectURL(new Blob([contents + (format === "csv" ? "\r\n" : "\n")],
    { type: format === "csv" ? "text/csv;charset=utf-8" : "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `math3d-torus-${record.runId}.${format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function startWolframTorus(bridge: WolframTorusBridge) {
  const jobId = crypto.randomUUID();
  const started = performance.now();
  let cancelled = false;
  let execution: Promise<WolframTorusReply> | undefined;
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
        execution = bridge.run(request.jobId);
        const response = await execution;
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
    if (cancelled) {
      // Keep the action busy until Electron has closed its owned kernel process.
      await execution?.catch(() => undefined);
      return { ok: false, message: "Computation cancelled." };
    }
    if (outcome.ok && isWolframTorusResult(outcome.result.output)) return { ok: true, result: outcome.result.output };
    if (outcome.ok) return { ok: false, message: "The reported Wolfram result did not match the torus operation contract." };
    if (outcome.code === "capability-unavailable") return { ok: false, message: (await bridge.status()).message };
    return { ok: false, message: outcome.scientificFailure?.message ?? outcome.message };
  });
  return { result,
    record: (result: WolframTorusResult): WolframTorusRecord => ({ schemaVersion: 1, runId: jobId,
      completedAt: new Date().toISOString(), durationMs: Math.round(performance.now() - started), source, result }),
    cancel: () => { cancelled = broker.cancel(jobId) || cancelled; } };
}
