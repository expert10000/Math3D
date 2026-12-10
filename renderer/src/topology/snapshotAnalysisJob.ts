import { canonicalJsonByteLength, createScientificJobRequest, matchesScientificSourceGeneration,
  type CanonicalJsonValue, type ScientificSourceGeneration } from "@math3d/core";
import type { InProcessScientificJobAdapter } from "@math3d/kernel";
import { isTopologySnapshotOutput, TOPOLOGY_SNAPSHOT_OPERATION, type TopologySnapshotPayload } from "./snapshotAnalysisOperation";

export interface TopologySnapshotWorker {
  postMessage(value: unknown): void;
  addEventListener(type: "message" | "error" | "messageerror", listener: (event: any) => void): void;
  removeEventListener(type: "message" | "error" | "messageerror", listener: (event: any) => void): void;
  terminate(): void;
}
export const createTopologySnapshotJobRequest = (jobId: string, source: ScientificSourceGeneration, payload: TopologySnapshotPayload) => createScientificJobRequest({
  jobId, source, operation: { type: TOPOLOGY_SNAPSHOT_OPERATION, payload: payload as unknown as CanonicalJsonValue },
  limits: { deadlineAt: Date.now() + 20_000, maxInputBytes: 512 * 1024, maxOutputBytes: 4 * 1024 * 1024,
    maxMemoryBytes: 8 * 1024 * 1024, maxWorkUnits: 512 * 1024 },
});

export const createTopologySnapshotJobAdapter = (
  createWorker: () => TopologySnapshotWorker = () => new Worker(new URL("../workers/topologySnapshotWorker.ts", import.meta.url), { type: "module" }),
): InProcessScientificJobAdapter => createTopologyWorkerJobAdapter(TOPOLOGY_SNAPSHOT_OPERATION, createWorker, isTopologySnapshotOutput);

/** Shared lifecycle for Topology's worker operations; no blocking fallback. */
export const createTopologyWorkerJobAdapter = (
  operationType: string,
  createWorker: () => TopologySnapshotWorker,
  isOutput: (value: unknown) => boolean,
): InProcessScientificJobAdapter => ({
  operationType,
  execute: (input, context) => new Promise<CanonicalJsonValue>((resolve, reject) => {
    let worker: TopologySnapshotWorker | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let settled = false;
    let reserved = 0;
    const finish = (error?: unknown, output?: CanonicalJsonValue) => {
      if (settled) return;
      settled = true;
      if (timer) clearInterval(timer);
      if (worker) {
        worker.removeEventListener("message", receive); worker.removeEventListener("error", fail); worker.removeEventListener("messageerror", fail);
        worker.terminate();
      }
      if (reserved) context.releaseMemory(reserved);
      if (error) reject(error); else resolve(output!);
    };
    const fail = (event: { message?: string }) => finish(new Error(event.message || "Topology worker could not produce a result."));
    const receive = (event: { data: any }) => {
      try {
        context.checkpoint();
        const message = event.data;
        if (!message || message.jobId !== input.jobId || !message.source || !matchesScientificSourceGeneration(message.source, input.source)) {
          throw new TypeError("Topology worker returned a different request/source.");
        }
        if (message.type === "error") throw new Error(message.message || "Topology worker failed.");
        if (message.type !== "result" || !isOutput(message.output)) throw new TypeError("Malformed Topology worker result.");
        context.reportProgress({ completed: 2, total: 2, message: "Verified snapshot analysis" });
        finish(undefined, message.output as CanonicalJsonValue);
      } catch (error) { finish(error); }
    };
    try {
      context.checkpoint();
      const inputBytes = canonicalJsonByteLength(input.payload);
      context.reserveMemory(inputBytes);
      reserved = inputBytes;
      context.consumeWork(inputBytes);
      context.reportProgress({ completed: 1, total: 2, message: "Analyzing snapshot in a worker" });
      worker = createWorker();
      worker.addEventListener("message", receive); worker.addEventListener("error", fail); worker.addEventListener("messageerror", fail);
      // Termination interrupts even a synchronous Smith reduction inside the worker.
      timer = setInterval(() => { try { context.checkpoint(); } catch (error) { finish(error); } }, 25);
      worker.postMessage({ jobId: input.jobId, source: input.source, payload: input.payload });
    } catch (error) { finish(error); }
  }),
});
