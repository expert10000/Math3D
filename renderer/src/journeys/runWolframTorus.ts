import { canonicalJsonByteLength, isScientificSourceGeneration, matchesScientificSourceGeneration, type ScientificSourceGeneration } from "@math3d/core";
import { ScientificExecutionBroker } from "@math3d/kernel";
import { isWolframTorusInput, isWolframTorusJobId, isWolframTorusResult, WOLFRAM_TORUS_INPUT, WOLFRAM_TORUS_OPERATION,
  WOLFRAM_TORUS_TOLERANCE, type WolframTorusBridge, type WolframTorusReply, type WolframTorusResult } from "@math3d/core/wolframTorusContract";
import { createTorusSource, torusRingAngle, type TorusSource } from "./scientificComputationTorus";

const limits = { maxInputBytes: 1024, maxOutputBytes: 96 * 1024, maxMemoryBytes: 512 * 1024 * 1024, maxWorkUnits: 512 };

export type WolframTorusRecord = {
  schemaVersion: 1;
  runId: string;
  completedAt: string;
  durationMs: number;
  source: ScientificSourceGeneration;
  result: WolframTorusResult;
};

export type TorusInvestigation = Readonly<{ source: TorusSource; records: readonly WolframTorusRecord[] }>;

const investigationKey = "math3d.scientific-computation.torus-investigation.v1";
const legacyRecordKey = "math3d.scientific-computation.torus-record.v1";
export const MAX_TORUS_RETAINED_REVISIONS = 10;

function matchesTorusSource(record: WolframTorusRecord, source: TorusSource): boolean {
  return matchesScientificSourceGeneration(record.source, source.identity);
}

export function readWolframTorusRecord(value: unknown): WolframTorusRecord | null {
  const record = value as WolframTorusRecord | null;
  if (record?.schemaVersion !== 1 || !isWolframTorusJobId(record.runId) ||
      typeof record.completedAt !== "string" || !Number.isFinite(Date.parse(record.completedAt)) ||
      !Number.isFinite(record.durationMs) || record.durationMs < 0 ||
      !isScientificSourceGeneration(record.source) ||
      !isWolframTorusInput(record.result?.input) || !isWolframTorusResult(record.result, record.result.input)) return null;
  return matchesTorusSource(record, createTorusSource(record.result.input, record.source.revision)) ? record : null;
}

export function loadTorusInvestigation(): TorusInvestigation {
  const source = createTorusSource(WOLFRAM_TORUS_INPUT, 1);
  try {
    const raw = localStorage.getItem(investigationKey);
    if (!raw) {
      const legacy = readWolframTorusRecord(JSON.parse(localStorage.getItem(legacyRecordKey) ?? "null"));
      return { source, records: legacy && matchesTorusSource(legacy, source) ? [legacy] : [] };
    }
    const saved = JSON.parse(raw);
    if (saved?.schemaVersion === 1 && isWolframTorusInput(saved.input) &&
        Number.isSafeInteger(saved.revision) && saved.revision >= 1 && saved.revision < Number.MAX_SAFE_INTEGER &&
        Array.isArray(saved.records)) {
      const restored = createTorusSource(saved.input, saved.revision);
      const records = saved.records.slice(0, MAX_TORUS_RETAINED_REVISIONS).map(readWolframTorusRecord)
        .filter((record: WolframTorusRecord | null): record is WolframTorusRecord =>
          record !== null && (record.source.revision < saved.revision || matchesTorusSource(record, restored)));
      return { source: restored, records };
    }
  } catch {
    // A corrupt or inaccessible browser record must never stop the journey from opening.
  }
  return { source, records: [] };
}

export function storeTorusInvestigation({ source, records }: TorusInvestigation): boolean {
  try {
    localStorage.setItem(investigationKey, JSON.stringify({
      schemaVersion: 1, input: source.input, revision: source.identity.revision, records,
    }));
    return true;
  } catch {
    return false;
  }
}

export function currentTorusRecord({ source, records }: TorusInvestigation): WolframTorusRecord | null {
  return records.find(record => matchesTorusSource(record, source)) ?? null;
}

export function retainTorusRecord(investigation: TorusInvestigation, record: WolframTorusRecord): TorusInvestigation {
  if (!matchesTorusSource(record, investigation.source)) return investigation;
  const previous = investigation.records.filter(entry => entry.source.revision !== record.source.revision);
  return { ...investigation, records: [record, ...previous].slice(0, MAX_TORUS_RETAINED_REVISIONS) };
}

export function exportWolframTorusRecord(record: WolframTorusRecord, format: "json" | "csv") {
  const { gaussian, mean } = record.result.samples;
  const csv = [
    "ring,v_radians,gaussian_curvature,mean_curvature,major_radius,minor_radius,source_revision,source_hash,run_id",
    ...gaussian.map((value, ring) => [ring, torusRingAngle(record.result.input, ring), value, mean[ring],
      record.result.input.major, record.result.input.minor, record.source.revision, record.source.structuralHash, record.runId].join(",")),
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

export function startWolframTorus(bridge: WolframTorusBridge, { input, identity: source }: TorusSource, policy?:unknown) {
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
        execution = bridge.run({ jobId: request.jobId, source: request.source, input },policy);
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
    operation: { type: WOLFRAM_TORUS_OPERATION, payload: input },
    limits: { ...limits, deadlineAt: Date.now() + 50_000 },
  }, { preferredBackendIds: ["wolfram"], allowFallback: false }).then(async (outcome): Promise<WolframTorusReply> => {
    if (cancelled) {
      // Keep the action busy until Electron has closed its owned kernel process.
      await execution?.catch(() => undefined);
      return { ok: false, message: "Computation cancelled." };
    }
    if (outcome.ok && isWolframTorusResult(outcome.result.output, input)) return { ok: true, result: outcome.result.output };
    if (outcome.ok) return { ok: false, message: "The reported Wolfram result did not match the torus operation contract." };
    if (outcome.code === "capability-unavailable") return { ok: false, message: (await bridge.status()).message };
    return { ok: false, message: outcome.scientificFailure?.message ?? outcome.message };
  });
  return { result,
    record: (result: WolframTorusResult): WolframTorusRecord => ({ schemaVersion: 1, runId: jobId,
      completedAt: new Date().toISOString(), durationMs: Math.round(performance.now() - started), source, result }),
    cancel: () => { cancelled = broker.cancel(jobId) || cancelled; } };
}

/** One reversible radius edit. The previous source and its evidence remain immutable. */
export function editTorusRadii(previous:TorusInvestigation,input:TorusSource["input"]){
  if(!isWolframTorusInput(input)||previous.source.identity.revision>=Number.MAX_SAFE_INTEGER-1)
    throw Error("Invalid torus edit.");
  const source=createTorusSource(input,previous.source.identity.revision+1);
  return {current:{...previous,source},undo:previous};
}
