import { useEffect, useRef, useState } from "react";
import { createScientificJobRequest, createStableDocumentId, structuralHash, type CanonicalJsonValue, type ScientificSourceGeneration, type TopologyDocument } from "@math3d/core";
import { createInProcessScientificJobService } from "@math3d/kernel";
import { createTopologyWorkerJobAdapter, type TopologySnapshotWorker } from "./snapshotAnalysisJob";
import { isTopologyPreviewOutput, TOPOLOGY_PREVIEW_OPERATION, type TopologyPreview, type TopologyPreviewPayload } from "./previewOperation";

export const previewSource = (document: TopologyDocument): ScientificSourceGeneration => ({
  documentId: document.identity.id, revision: document.identity.revision, generation: 1, structuralHash: document.identity.structuralHash,
});

export const startTopologyPreviewJob = (payload: TopologyPreviewPayload, source: ScientificSourceGeneration,
  resolveSource: () => ScientificSourceGeneration | null,
  createWorker: () => TopologySnapshotWorker = () => new Worker(new URL("../workers/topologyPreviewWorker.ts", import.meta.url), { type: "module" })) => {
  const service = createInProcessScientificJobService({ resolveSource, adapters: [createTopologyWorkerJobAdapter(TOPOLOGY_PREVIEW_OPERATION, createWorker, isTopologyPreviewOutput)] });
  const jobId = `topology-preview-${Date.now()}-${++jobSequence}`;
  const request = createScientificJobRequest({ jobId, source, operation: { type: TOPOLOGY_PREVIEW_OPERATION, payload: payload as unknown as CanonicalJsonValue },
    limits: { deadlineAt: Date.now() + 20_000, maxInputBytes: 1024 * 1024, maxOutputBytes: 16 * 1024 * 1024, maxMemoryBytes: 32 * 1024 * 1024, maxWorkUnits: 1024 * 1024 } });
  return { cancel: () => service.cancel(jobId), outcome: service.submit(request) };
};
let jobSequence = 0;

export const useTopologyPreview = (document: TopologyDocument | null, initial?: TopologyPreview) => {
  const key = document ? JSON.stringify(document) : "";
  const latest = useRef(document); latest.current = document;
  const [state, setState] = useState<{ key: string; value?: TopologyPreview; error?: string }>(() => ({ key, value: initial }));
  const [attempt, setAttempt] = useState(0);
  const active = useRef<ReturnType<typeof startTopologyPreviewJob> | null>(null);
  const seededKey = useRef(initial ? key : null);
  useEffect(() => {
    if (!document || seededKey.current === key) return;
    let alive = true;
    const job = startTopologyPreviewJob({ kind: "preview", document }, previewSource(document), () => latest.current ? previewSource(latest.current) : null);
    active.current = job;
    setState({ key });
    void job.outcome.then((outcome) => {
      if (!alive) return;
      active.current = null;
      const output: unknown = outcome.ok ? outcome.output : null;
      setState(outcome.ok && isTopologyPreviewOutput(output) && output.kind === "preview"
        ? { key, value: output.preview }
        : { key, error: outcome.ok ? "Invalid preview result." : outcome.code === "cancelled" ? "Preview cancelled." : outcome.message });
    });
    return () => { alive = false; job.cancel(); active.current = null; };
  }, [key, attempt]);
  const value = state.key === key ? state.value ?? null : null;
  return { value, busy: !!document && !value && !(state.key === key && state.error), error: state.key === key ? state.error : undefined,
    cancel: () => active.current?.cancel(), retry: () => { seededKey.current = null; setAttempt((n) => n + 1); } };
};

export const TopologyPreviewStatus = ({ job }: { job: Pick<ReturnType<typeof useTopologyPreview>, "busy" | "error" | "retry" | "cancel"> }) => (
  <div role="status" data-testid="topology-preview-status">
    {job.busy ? "Computing diagram and Algebra previews…" : job.error ?? "Preview is updating…"}
    {job.busy ? <button type="button" onClick={job.cancel}>Cancel preview</button> : <button type="button" onClick={job.retry}>Retry preview</button>}
  </div>
);

export const migrateTopologyDocumentInWorker = async (value: unknown, signal?: AbortSignal) => {
  const source: ScientificSourceGeneration = { documentId: createStableDocumentId("topology-import", {}), revision: 1, generation: 1, structuralHash: structuralHash(value as CanonicalJsonValue) };
  const job = startTopologyPreviewJob({ kind: "migrate", value }, source, () => signal?.aborted ? null : source);
  const cancel = () => { job.cancel(); };
  signal?.addEventListener("abort", cancel, { once: true });
  if (signal?.aborted) cancel();
  const outcome = await job.outcome.finally(() => signal?.removeEventListener("abort", cancel));
  const output: unknown = outcome.ok ? outcome.output : null;
  if (!outcome.ok) throw new Error(outcome.message);
  if (!isTopologyPreviewOutput(output) || output.kind !== "migrate") throw new Error("Invalid imported preview result.");
  return output.loaded;
};
