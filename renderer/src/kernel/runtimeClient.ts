import { createScientificExecutionBroker, type ScientificExecutionBackend } from "@math3d/kernel";
import {
  createScientificJobRequest,
  createStableDocumentId,
  structuralHash,
  canonicalJsonByteLength,
  type RuntimeReply,
  type RuntimeRequest,
  type ScientificSourceGeneration,
} from "@math3d/core";

const operationType = "language.native";
const limits = { maxInputBytes: 65536, maxOutputBytes: 524288, maxMemoryBytes: 1048576, maxWorkUnits: 2048 };

// One private worker per active inspector. Preserve its pure cache between
// completed requests. Terminate on supersession, timeout, unmount or cancel.
export function runtimeClient(
  create = () =>
    new Worker(new URL("../workers/languageRuntimeWorker.ts", import.meta.url), { type: "module" }),
) {
  let generation = 0,
    port: Worker | undefined,
    source: ScientificSourceGeneration | null = null;
  let active = "",
    stop: (() => void) | undefined;
  const documentId = createStableDocumentId("language", { scope: "isolated" });
  function close() {
    port?.terminate();
    port = undefined;
    stop?.();
    stop = undefined;
  }
  const backend: ScientificExecutionBackend = {
    backendId: "native:language",
    backendVersion: "1.0.0",
    transport: "worker",
    priority: 1,
    supportsCancellation: true,
    discover: () => ({
      available: true,
      operations: [{ operationType, retrySafety: "idempotent", ...limits }],
    }),
    cancel(id) {
      if (id === active) close();
    },
    execute(job) {
      return new Promise((resolve, reject) => {
        const worker = (port ??= create());
        stop = () => reject(Error("Worker stopped"));
        worker.onerror = () => {
          if (worker === port && active === job.jobId) close();
        };
        worker.onmessage = ({ data }) => {
          if (worker !== port || data.id !== job.jobId || typeof data.reply !== "string") return;
          stop = undefined;
          resolve({
            ok: true,
            schemaVersion: 1,
            jobId: job.jobId,
            source: job.source,
            operationType,
            output: data.reply,
            outputBytes: canonicalJsonByteLength(data.reply),
          });
        };
        worker.postMessage({ id: job.jobId, input: job.operation.payload });
      });
    },
  };
  const broker = createScientificExecutionBroker({
    backends: [backend],
    resolveSource: () => source,
    maxAttemptsPerBackend: 1,
  });
  function cancel() {
    generation++;
    if (active) broker.cancel(active);
    active = "";
    source = null;
    close();
  }
  async function run(request: RuntimeRequest): Promise<RuntimeReply | undefined> {
    if (active) cancel();
    const id = ++generation,
      payload = JSON.parse(JSON.stringify(request));
    source = { documentId, revision: id, generation: id, structuralHash: structuralHash(payload) };
    const jobId = (active = "language:" + id);
    try {
      const job = createScientificJobRequest({
        jobId,
        source,
        operation: { type: operationType, payload },
        limits: { ...limits, deadlineAt: Date.now() + 15000 },
      });
      const outcome = await broker.submit(job);
      if (id !== generation) return;
      if (!outcome.ok) throw Error(outcome.message);
      return JSON.parse(String(outcome.result.output));
    } catch (error) {
      if (generation === id) {
        close();
        throw error;
      }
    } finally {
      if (generation === id) active = "";
    }
  }
  return { run, cancel };
}
