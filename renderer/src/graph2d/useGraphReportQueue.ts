import { useEffect, useRef, useState } from "react";
import { graphReportResultCurrent, validateGraphReportSettings, type Graph2DDocument,
  type GraphReportOperation, type GraphReportResult, type GraphReportSettings, type Graph2DProbeContext } from "@math3d/core";
export type GraphReportJob = { id: string; objectId: string; label: string; operation: GraphReportOperation;
  status: "queued" | "running" | "complete" | "incomplete" | "unsupported" | "failed" | "cancelled"; error?: string };
export function useGraphReportQueue(document: Graph2DDocument, open: boolean, context: Graph2DProbeContext = {}) {
  const latest = useRef(document); latest.current = document;
  const active = useRef<{ worker: Worker | null; stop: () => void } | null>(null);
  const [jobs, setJobs] = useState<GraphReportJob[]>([]), [results, setResults] = useState<GraphReportResult[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const cancel = () => {
    active.current?.stop(); active.current?.worker?.terminate(); active.current = null;
    setJobs(old => old.map(j => j.status === "queued" || j.status === "running" ? { ...j, status: "cancelled" } : j)); setBusy(false);
  };
  useEffect(() => { cancel(); }, [document.identity.id, document.identity.revision, document.identity.structuralHash]);
  useEffect(() => { if (!open) cancel(); }, [open]);
  useEffect(() => () => { active.current?.stop(); active.current?.worker?.terminate(); }, []);
  const start = async (ids: string[], operations: GraphReportOperation[], settings: GraphReportSettings,
    compatible?: (objectId: string, operation: GraphReportOperation) => boolean) => {
    if (active.current) return;
    try { validateGraphReportSettings(settings); } catch (e) { setError((e as Error).message); return; }
    const requests = ids.flatMap(objectId => operations.filter(operation => !compatible || compatible(objectId, operation)).map(operation => ({ objectId, operation })));
    if (!requests.length || requests.length > 48) {
      setError("Choose a source and operations; at most 48 source/operation jobs fit one report run."); return;
    }
    const source = latest.current;
    const plan: GraphReportJob[] = requests.map(({ objectId, operation }) => ({ id: crypto.randomUUID(), objectId,
      label: source.source.objects.find(o => o.id === objectId)?.label ?? objectId, operation, status: "queued" }));
    setJobs(plan); setBusy(true); setError("");
    let stopped = false, rejectStep = () => {};
    const completed: GraphReportResult[] = []; let failed = false;
    const run = { worker: null as Worker | null, stop: () => { stopped = true; rejectStep(); } }; active.current = run;
    const update = (id: string, patch: Partial<GraphReportJob>) => setJobs(old => old.map(j => j.id === id ? { ...j, ...patch } : j));
    try {
      for (const job of plan) {
        if (stopped) break;
        update(job.id, { status: "running" });
        try {
          const result = await new Promise<GraphReportResult>((resolve, reject) => {
            const worker = new Worker(new URL("./graphReportWorker.ts", import.meta.url), { type: "module" }); run.worker = worker;
            let done = false;
            const finish = (result?: GraphReportResult, error?: string) => {
              if (done) return; done = true; clearTimeout(deadline); worker.terminate(); run.worker = null;
              if (error) reject(new Error(error)); else resolve(result!);
            };
            const deadline = setTimeout(() => finish(undefined, "Report job exceeded its 10 second worker deadline."), 10000);
            rejectStep = () => finish(undefined, "Cancelled");
            worker.onmessage = event => finish(event.data.result, event.data.error);
            worker.onerror = event => { event.preventDefault(); finish(undefined, event.message || "Report worker failed."); };
            worker.onmessageerror = () => finish(undefined, "Report worker message could not be read.");
            const object = source.source.objects.find(o => o.id === job.objectId);
            worker.postMessage({ document: source, objectId: job.objectId, operation: job.operation, settings,
              rows: job.operation === "regression" && object?.kind === "point-series" ? context.pointTables?.[object.table.id] ?? null : null });
          });
          if (stopped) break;
          if (!graphReportResultCurrent(latest.current, result)) { update(job.id, { status: "cancelled", error: "Source changed; publication withheld." }); continue; }
          setResults(old => [...old.filter(r => r.id !== result.id), result].slice(-48));
          completed.push(result);
          update(job.id, { status: result.status });
        } catch (e) { failed = true; if (!stopped) update(job.id, { status: "failed", error: (e as Error).message }); }
      }
    } finally { if (active.current === run) { active.current = null; setBusy(false); } }
    return { results: completed, cancelled: stopped, failed };
  };
  return { jobs, results, busy, error, start, cancel, load: (results: GraphReportResult[]) => { cancel(); setResults(results.slice(0, 48)); } };
}
