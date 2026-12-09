import { describe, expect, it } from "vitest";
import { adaptCurveDefinition } from "./infrastructure";
import { CurveDocumentAdapter, curveDocumentFromLegacyDefinition } from "./curveDocumentAdapter";
import { CurveAnalysisKernelBridge } from "./curveAnalysisKernelBridge";
import { CurveScientificJob, CURVE_SCIENTIFIC_OPERATION } from "./curveScientificJob";
import { executeCurveWorkerRequest, type CurveWorkerInbound, type CurveWorkerOutbound } from "./curveComputation";
import { CurveWorkerCoordinator, type CurveWorkerLike } from "./curveWorkerCoordinator";
import { discoverScientificBackends, getComputeJobs } from "../features/computeCenter/scientificJobTelemetry";

class InlineWorker implements CurveWorkerLike {
  readonly listeners = new Set<(event: MessageEvent<CurveWorkerOutbound>) => void>();
  readonly cancelled = new Set<string>();
  runs = 0;
  postMessage(message: CurveWorkerInbound) {
    if (message.type === "cancel") { this.cancelled.add(message.requestId); return; }
    this.runs += 1;
    const request = message.request;
    void executeCurveWorkerRequest(request, (value) => this.emit(value), () => this.cancelled.has(request.requestId)).then((value) => this.emit(value));
  }
  addEventListener(_type: "message", listener: (event: MessageEvent<CurveWorkerOutbound>) => void) { this.listeners.add(listener); }
  removeEventListener(_type: "message", listener: (event: MessageEvent<CurveWorkerOutbound>) => void) { this.listeners.delete(listener); }
  terminate() { /* no-op */ }
  emit(value: CurveWorkerOutbound) { queueMicrotask(() => this.listeners.forEach((listener) => listener({ data: value } as MessageEvent<CurveWorkerOutbound>))); }
}
class ManualWorker extends InlineWorker {
  override postMessage(message: CurveWorkerInbound) {
    if (message.type === "cancel") this.cancelled.add(message.requestId);
  }
}

const definition = adaptCurveDefinition({
  id: "scientific-curve", revision: 1, label: "Scientific curve", representation: "bezier", dimension: 2,
  domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false },
  controlPoints: [[0, 0], [1, 1], [2, 0]], degree: 2,
});

describe("GK12 Curve scientific job", () => {
  it("publishes numerical fit evidence with measured tolerance failure and a self-describing artifact", async () => {
    const adapter = new CurveDocumentAdapter(curveDocumentFromLegacyDefinition(definition));
    const bridge = new CurveAnalysisKernelBridge(() => adapter), worker = new InlineWorker();
    const coordinator = new CurveWorkerCoordinator(() => worker, undefined, () => 1), jobs = new CurveScientificJob(bridge, coordinator);
    const parameters = Float64Array.from({ length: 41 }, (_, i) => i / 40);
    const positions = Float64Array.from(Array.from(parameters).flatMap(t => [2 * t, 2 * t * (1 - t), 0]));
    const request = coordinator.createRequest({ definition, operation: "spline-fit", positions, parameterValues: parameters,
      workload: "1k", tolerance: 1e-6, parameters: { dimension: 2, degree: 1, controlPoints: 2 } });
    const outcome = await jobs.submit(request).promise;
    expect(outcome.broker.ok).toBe(true); expect(outcome.result?.status).toBe("numerical");
    expect(outcome.result?.summary).toMatchObject({ accepted: false, residualReported: true, toleranceValidated: true, controlPoints: 2 });
    expect(outcome.result?.provenance.operation.algorithm).toContain("least squares");
    expect(outcome.result?.warnings.join(" ")).toContain("exceeds");
    jobs.dispose();
  });

  it("discovers the worker backend, publishes a source-bound result, and reuses the cache", async () => {
    const adapter = new CurveDocumentAdapter(curveDocumentFromLegacyDefinition(definition));
    const bridge = new CurveAnalysisKernelBridge(() => adapter);
    const worker = new InlineWorker();
    const coordinator = new CurveWorkerCoordinator(() => worker, undefined, () => 1);
    const jobs = new CurveScientificJob(bridge, coordinator);
    expect((await jobs.capabilities()).some((backend) => backend.operations.some((operation) => operation.operationType === CURVE_SCIENTIFIC_OPERATION))).toBe(true);
    expect((await discoverScientificBackends()).some((backend) => backend.backendId === "curve-worker" && backend.availability === "available")).toBe(true);
    expect((await jobs.executionCapabilities()).find((capability) => capability.operation.id === CURVE_SCIENTIFIC_OPERATION)?.availableBackends.map((backend) => backend.backendId)).toEqual(["curve-worker"]);
    const request = coordinator.createRequest({ definition, operation: "sampling", positions: new Float64Array([0, 0, 0, 1, 1, 0, 2, 0, 0]), targetCount: 1_000, workload: "1k" });
    const progress: string[] = [];
    const telemetryProgress: number[] = [];
    const first = await jobs.submit(request, (value) => {
      progress.push(value.phase);
      const fraction = getComputeJobs().find((job) => job.jobId === request.requestId)?.progress;
      if (fraction !== null && fraction !== undefined) telemetryProgress.push(fraction);
    }).promise;
    expect(first.broker.ok).toBe(true);
    expect(first.artifact?.state).toBe("ready");
    expect(first.result?.status).toBe("numerical");
    expect(progress).toContain("coarse preview");
    expect(telemetryProgress.some((fraction) => fraction > 0 && fraction < 1)).toBe(true);
    expect(getComputeJobs().find((job) => job.jobId === request.requestId)).toMatchObject({ status: "complete", progress: 1, backendId: "curve-worker" });
    expect(bridge.artifacts().resolve(first.result!.artifacts[0], adapter.sourceGeneration()).ok).toBe(true);
    const cached = await jobs.submit({ ...request, requestId: `${request.requestId}:cached` }).promise;
    expect(cached.broker.ok).toBe(true);
    expect(cached.artifact?.state).toBe("cached");
    expect(worker.runs).toBe(1);
    adapter.commitControlPoints([[0, 0], [1, 2], [2, 0]]);
    bridge.invalidate();
    expect(bridge.artifacts().resolve(first.result!.artifacts[0], adapter.sourceGeneration()).ok).toBe(false);
    jobs.dispose();
  });
  it("cancels through the broker and worker without publishing a result", async () => {
    const adapter = new CurveDocumentAdapter(curveDocumentFromLegacyDefinition(definition));
    const bridge = new CurveAnalysisKernelBridge(() => adapter);
    const coordinator = new CurveWorkerCoordinator(() => new ManualWorker(), undefined, () => 1);
    const jobs = new CurveScientificJob(bridge, coordinator);
    const request = coordinator.createRequest({ definition, operation: "sampling", positions: new Float64Array([0, 0, 0, 1, 1, 0]), targetCount: 1_000, workload: "1k" });
    const handle = jobs.submit(request);
    await new Promise((resolve) => setTimeout(resolve, 0));
    handle.cancel();
    const outcome = await handle.promise;
    expect(outcome.broker.ok).toBe(false);
    if (!outcome.broker.ok) expect(outcome.broker.code).toBe("cancelled");
    expect(getComputeJobs().find((job) => job.jobId === request.requestId)?.status).toBe("cancelled");
    expect(bridge.results()).toEqual([]);
    jobs.dispose();
  });
});
