import { describe, expect, it } from "vitest";
import { adaptCurveDefinition } from "./infrastructure";
import { DEFAULT_REPORT_SETTINGS } from "./curveReportAnalysis";
import { executeCurveReportRequest, type CurveReportRequest, type CurveReportProgress, type CurveReportResponse } from "./curveReportExecution";
import { CurveReportCoordinator, type CurveReportWorkerLike } from "./curveReportCoordinator";

class ManualWorker implements CurveReportWorkerLike {
  onmessage: CurveReportWorkerLike["onmessage"] = null;
  onerror: CurveReportWorkerLike["onerror"] = null;
  onmessageerror: CurveReportWorkerLike["onmessageerror"] = null;
  request: CurveReportRequest | null = null; terminated = false;
  postMessage(request: CurveReportRequest) { this.request = request; }
  terminate() { this.terminated = true; }
  complete() { const request = this.request!; this.onmessage?.({ data: executeCurveReportRequest(request, p => this.onmessage?.({ data: p } as MessageEvent)) } as MessageEvent); }
}
const definition = adaptCurveDefinition({ id: "curve", revision: 1, label: "Curve", representation: "polyline", dimension: 2,
  domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false }, points: [[0,0],[1,1]] });
const input = { definition, fingerprint: definition.fingerprint, operation: "analysis" as const, settings: DEFAULT_REPORT_SETTINGS,
  source: { kind: "polyline" as const, points: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 0 }] } };

describe("dedicated Curve report job lifecycle", () => {
  it("publishes matching results and releases its worker", async () => {
    const worker = new ManualWorker(), progress: CurveReportProgress[] = [];
    const coordinator = new CurveReportCoordinator(() => worker, () => definition.fingerprint);
    const job = coordinator.submit(input, { onProgress: p => progress.push(p) }); worker.complete();
    expect(await job.promise).toMatchObject({ state: "ready", operation: "analysis", fingerprint: definition.fingerprint });
    expect(progress.at(-1)?.fraction).toBe(1); expect(worker.terminated).toBe(true); expect(worker.onmessage).toBeNull();
  });
  it("captures independent input data before asynchronous execution", async () => {
    const worker = new ManualWorker(), coordinator = new CurveReportCoordinator(() => worker, () => definition.fingerprint);
    const source = structuredClone(input);
    const job = coordinator.submit(source);
    source.source.points[1].x = 100;
    source.settings.samples = 2049;
    expect(worker.request!.source).toEqual(input.source);
    expect(worker.request!.settings.samples).toBe(DEFAULT_REPORT_SETTINGS.samples);
    worker.complete();expect((await job.promise).state).toBe("ready");
  });
  it("terminates cancelled and superseded workers and ignores their late callbacks", async () => {
    const workers: ManualWorker[] = [], coordinator = new CurveReportCoordinator(() => { const w = new ManualWorker(); workers.push(w); return w; }, () => definition.fingerprint);
    const first = coordinator.submit(input), late = workers[0].onmessage;
    const next = coordinator.submit(input);
    expect((await first.promise).state).toBe("superseded"); expect(workers[0].terminated).toBe(true);
    late?.({ data: executeCurveReportRequest(workers[0].request!, () => {}) } as MessageEvent);
    next.cancel(); expect((await next.promise).state).toBe("cancelled"); expect(workers[1].terminated).toBe(true);
    const retry = coordinator.submit(input); workers[2].complete(); expect((await retry.promise).state).toBe("ready");
  });
  it("rejects source edits and mismatched worker publications", async () => {
    let fingerprint = definition.fingerprint;
    const worker = new ManualWorker(), coordinator = new CurveReportCoordinator(() => worker, () => fingerprint);
    const pending = coordinator.submit(input); fingerprint = "new-source"; worker.complete();
    expect((await pending.promise).state).toBe("stale");
    const before = coordinator.submit(input); expect((await before.promise).state).toBe("stale");
    fingerprint = definition.fingerprint;
    const wrong = coordinator.submit(input);
    worker.onmessage?.({ data: { type: "error", requestId: wrong.requestId, operation: "analysis", fingerprint: "wrong", message: "wrong" } } as MessageEvent<CurveReportResponse>);
    expect(await wrong.promise).toMatchObject({ state: "failed", message: expect.stringContaining("mismatched") });
  });
  it("settles deadlines, startup failures, message errors, and oversized requests", async () => {
    const worker = new ManualWorker(), coordinator = new CurveReportCoordinator(() => worker, () => definition.fingerprint);
    const timeout = coordinator.submit(input, { timeoutMs: 5 }); expect((await timeout.promise).state).toBe("timed-out"); expect(worker.terminated).toBe(true);
    const failed = coordinator.submit(input); worker.onerror?.(new Event("error")); expect((await failed.promise).state).toBe("failed");
    const unreadable = coordinator.submit(input); worker.onmessageerror?.({} as MessageEvent); expect((await unreadable.promise).state).toBe("failed");
    const startup = new CurveReportCoordinator(() => { throw new Error("Worker unavailable"); }, () => definition.fingerprint);
    expect((await startup.submit(input).promise).state).toBe("failed");
    const oversized = coordinator.submit({ ...input, definition: { ...definition, warnings: ["x".repeat(3 * 1024 * 1024)] } });
    expect(await oversized.promise).toMatchObject({ state: "failed", message: expect.stringContaining("input budget") });
    coordinator.dispose();
  });
});
