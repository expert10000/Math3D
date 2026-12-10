import { CURVE_REPORT_JOB_LIMITS, type CurveReportOperation, type CurveReportProgress, type CurveReportRequest, type CurveReportResponse } from "./curveReportExecution";

export type CurveReportWorkerLike = {
  onmessage: ((event: MessageEvent<CurveReportResponse | CurveReportProgress>) => void) | null;
  onerror: ((event: Event) => void) | null;
  onmessageerror: ((event: MessageEvent) => void) | null;
  postMessage: (request: CurveReportRequest) => void;
  terminate: () => void;
};
export type CurveReportOutcome = Extract<CurveReportResponse, { type: "result" }> & { state: "ready" }
  | { state: "cancelled" | "superseded" | "stale" | "failed" | "timed-out"; requestId: string; operation: CurveReportOperation; fingerprint: string; message: string };
export type CurveReportJobHandle = { requestId: string; promise: Promise<CurveReportOutcome>; cancel: () => void };
type Pending = { request: CurveReportRequest; worker: CurveReportWorkerLike | null; timer: ReturnType<typeof setTimeout> | null;
  resolve: (value: CurveReportOutcome) => void };

/** One active report job. A fresh worker for each job makes cancellation immediate
 * even inside synchronous Curve Core routines and bounds retained worker memory. */
export class CurveReportCoordinator {
  private active: Pending | null = null;
  private sequence = 0;
  private readonly factory: () => CurveReportWorkerLike;
  private readonly currentFingerprint: () => string;
  constructor(factory: () => CurveReportWorkerLike, currentFingerprint: () => string) {
    this.factory = factory;
    this.currentFingerprint = currentFingerprint;
  }

  submit(input: Omit<CurveReportRequest, "requestId">, options: { timeoutMs?: number; onProgress?: (progress: CurveReportProgress) => void } = {}): CurveReportJobHandle {
    this.stop("superseded", "A newer report computation superseded this job.");
    let request = { ...input, requestId: `curve-report:${++this.sequence}` };
    let resolve!: (value: CurveReportOutcome) => void;
    const promise = new Promise<CurveReportOutcome>(done => { resolve = done; });
    const pending: Pending = { request, worker: null, timer: null, resolve };
    this.active = pending;
    const fail = (message: string) => { if (this.active === pending) this.stop("failed", message); };
    try {
      if (request.fingerprint !== request.definition.fingerprint || request.fingerprint !== this.currentFingerprint()) {
        this.stop("stale", "The Curve source changed before report submission.");
      } else if (JSON.stringify(request).length * 2 > CURVE_REPORT_JOB_LIMITS.inputBytes) {
        this.stop("failed", "Curve report source exceeds the 4 MiB input budget. Trim or simplify the source definition.");
      } else {
        request = structuredClone(request); pending.request = request;
        const worker = this.factory(); pending.worker = worker;
        worker.onmessage = event => {
          if (this.active !== pending) return;
          const message = event.data;
          if (message.requestId !== request.requestId) return;
          if (this.currentFingerprint() !== request.fingerprint) { this.stop("stale", "The Curve source changed; the old report was discarded."); return; }
          if (message.fingerprint !== request.fingerprint || message.operation !== request.operation) { fail("Report worker returned a mismatched source or operation."); return; }
          if (message.type === "progress") { options.onProgress?.(message); return; }
          if (message.type === "error") { fail(message.message); return; }
          this.clean(pending); this.active = null;
          resolve({ ...message, state: "ready" });
        };
        worker.onerror = () => fail("Curve report worker failed to start or compute. Retry the report; the previous report is retained.");
        worker.onmessageerror = () => fail("Curve report worker returned unreadable data. Retry the report.");
        pending.timer = setTimeout(() => {
          if (this.active === pending) this.stop("timed-out", `Curve report exceeded its ${options.timeoutMs ?? CURVE_REPORT_JOB_LIMITS.timeoutMs} ms deadline. Reduce the sample budget or simplify the source.`);
        }, options.timeoutMs ?? CURVE_REPORT_JOB_LIMITS.timeoutMs);
        worker.postMessage(request);
      }
    } catch (error) { fail(`Curve report could not be started: ${String(error)}`); }
    return { requestId: request.requestId, promise, cancel: () => { if (this.active === pending) this.stop("cancelled", "Report computation cancelled. The previous report is retained."); } };
  }

  cancel() { this.stop("cancelled", "Report computation cancelled. The previous report is retained."); }
  dispose() { this.cancel(); }
  private clean(pending: Pending) {
    if (pending.timer != null) clearTimeout(pending.timer);
    if (pending.worker) {
      pending.worker.onmessage = null; pending.worker.onerror = null; pending.worker.onmessageerror = null;
      pending.worker.terminate();
    }
  }
  private stop(state: Exclude<CurveReportOutcome["state"], "ready">, message: string) {
    const pending = this.active; if (!pending) return;
    this.active = null; this.clean(pending);
    pending.resolve({ state, requestId: pending.request.requestId, operation: pending.request.operation, fingerprint: pending.request.fingerprint, message });
  }
}

export const createBrowserCurveReportCoordinator = (currentFingerprint: () => string) => new CurveReportCoordinator(
  () => new Worker(new URL("../workers/curveReportWorker.ts", import.meta.url), { type: "module" }) as unknown as CurveReportWorkerLike,
  currentFingerprint,
);
