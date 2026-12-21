import { describe, expect, it, vi } from "vitest";
import {
  createEmptyGraph2DDocument,
  resolveGraph2DConstructions,
  type Graph2DSceneSamplingRequest,
} from "@math3d/core";
import { startGraph2DSamplingTask, type Graph2DSamplingWorker } from "./graph2dSamplingTask";

const request: Graph2DSceneSamplingRequest = {
  document: createEmptyGraph2DDocument("job-test"),
  viewport: { xMin: -1, xMax: 1, yMin: -1, yMax: 1, aspect: "free" },
  width: 100,
  height: 100,
  interaction: false,
};
const worker = (): Graph2DSamplingWorker => ({
  postMessage: vi.fn(),
  terminate: vi.fn(),
  onmessage: null,
  onerror: null,
});
describe("real sampling worker lifecycle", () => {
  it("terminates on replacement/unmount and ignores late captured callbacks", () => {
    const first = worker(),
      publish = vi.fn();
    const cancel = startGraph2DSamplingTask(first, "first", request, publish);
    const lateMessage = first.onmessage!;
    cancel();
    cancel();
    lateMessage({ data: { jobId: "first", series: [] } } as MessageEvent);
    expect(first.terminate).toHaveBeenCalledTimes(1);
    expect(first.onmessage).toBeNull();
    expect(publish).not.toHaveBeenCalled();
  });
  it("accepts only its current job and disposes after completion", () => {
    const current = worker(),
      publish = vi.fn();
    startGraph2DSamplingTask(current, "current", request, publish);
    current.onmessage!({ data: { jobId: "stale", series: [] } } as MessageEvent);
    expect(publish).not.toHaveBeenCalled();
    const constructions = resolveGraph2DConstructions(request.document);
    current.onmessage!({ data: { jobId: "current", series: [], constructions } } as MessageEvent);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(current.terminate).toHaveBeenCalledTimes(1);
    expect(publish.mock.calls[0]?.[2]).toEqual(constructions);
  });
  it("enforces timeout and cleans worker errors", () => {
    vi.useFakeTimers();
    try {
      const slow = worker(),
        publish = vi.fn();
      startGraph2DSamplingTask(slow, "slow", request, publish, 20);
      vi.advanceTimersByTime(21);
      expect(slow.terminate).toHaveBeenCalledTimes(1);
      expect(publish.mock.calls[0]?.[1]).toMatch(/time budget/);
      const failed = worker();
      startGraph2DSamplingTask(failed, "failed", request, publish);
      failed.onerror!();
      expect(failed.terminate).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
  it("hands a worker runtime failure to bounded host recovery once", () => {
    const failed = worker(),
      publish = vi.fn(),
      recover = vi.fn();
    startGraph2DSamplingTask(failed, "recover", request, publish, 5000, recover);
    const lateError = failed.onerror!;
    lateError({ message: "module load failed" } as ErrorEvent);
    lateError({ message: "module load failed" } as ErrorEvent);
    expect(failed.terminate).toHaveBeenCalledTimes(1);
    expect(recover).toHaveBeenCalledOnce();
    expect(recover).toHaveBeenCalledWith("module load failed");
    expect(publish).not.toHaveBeenCalled();
  });
});

it("GC23 reuses a completed worker without transferring callbacks across generations", () => {
  const w = worker(),
    first = vi.fn(),
    next = vi.fn(),
    idle = vi.fn();
  const dispose = startGraph2DSamplingTask(
    w,
    "a",
    { ...request, interaction: true },
    first,
    5000,
    undefined,
    idle,
  );
  const old = w.onmessage!;
  old({ data: { jobId: "a", series: [] } } as MessageEvent);
  dispose();
  expect(idle).toHaveBeenCalledWith(w);
  expect(w.terminate).not.toHaveBeenCalled();
  const cancel = startGraph2DSamplingTask(
    w,
    "b",
    { ...request, interaction: true },
    next,
    5000,
    undefined,
    idle,
  );
  old({ data: { jobId: "a", series: [] } } as MessageEvent);
  w.onmessage!({ data: { jobId: "a", series: [] } } as MessageEvent);
  expect(first).toHaveBeenCalledTimes(1);
  expect(next).not.toHaveBeenCalled();
  cancel();
  expect(idle).toHaveBeenCalledTimes(1);
  expect(w.terminate).toHaveBeenCalledTimes(1);
});
