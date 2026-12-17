import { afterEach, describe, expect, it, vi } from "vitest";
import { createAtlasReference, createAtlasSurfaceDocument } from "@math3d/core";
import { runNativeGeometryStudy } from "./nativeGeometryStudy";
import { qualifyNativeGeometryStudy, nativeGeometryQualificationJson } from "./nativeGeometryQualification";
import { NATIVE_GEOMETRY_QUALIFICATION_TIMEOUT_MS, NATIVE_GEOMETRY_WORKER_STARTUP_MS, startNativeGeometryQualification } from "./nativeGeometryQualificationJob";

type WorkerPort = Pick<Worker, "onmessage" | "onerror" | "onmessageerror" | "postMessage" | "terminate">;
const mockWorker = () => ({
  onmessage: null as WorkerPort["onmessage"],
  onerror: null as WorkerPort["onerror"],
  onmessageerror: null as WorkerPort["onmessageerror"],
  postMessage: vi.fn(),
  terminate: vi.fn(),
});
const source = createAtlasSurfaceDocument(createAtlasReference("torus"));
const study = runNativeGeometryStudy(source);

afterEach(() => vi.useRealTimers());

describe("bounded native geometry qualification worker", () => {
  it("uses a single bounded deadline and preserves the exact report through worker cloning", async () => {
    const worker = mockWorker();
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    const job = startNativeGeometryQualification(study, () => worker);
    expect(worker.postMessage).toHaveBeenCalledOnce();
    const request = structuredClone(worker.postMessage.mock.calls[0]![0]);
    expect(request.deadlineMs).toBe(Date.now() + NATIVE_GEOMETRY_QUALIFICATION_TIMEOUT_MS);
    // A real CI click took >6 seconds. A slow worker must still have a bounded
    // opportunity to publish the complete scientific report.
    await vi.advanceTimersByTimeAsync(6_500);
    expect(worker.terminate).not.toHaveBeenCalled();
    const expected = qualifyNativeGeometryStudy(study, source);
    const response = qualifyNativeGeometryStudy(request.study, request.study.report.source, { deadlineMs: request.deadlineMs });
    expect(response.report.status).toBe("qualified");
    expect(nativeGeometryQualificationJson(response)).toBe(nativeGeometryQualificationJson(expected));
    worker.onmessage?.({ data: { ok: true, qualification: structuredClone(response) } } as MessageEvent);
    const outcome = await job.result;
    expect(outcome).toEqual({ status: "report", qualification: expected });
    expect(worker.terminate).toHaveBeenCalledOnce();
  }, 20_000);

  it("does not convert a limited scientific result into qualified evidence", async () => {
    const worker = mockWorker();
    const job = startNativeGeometryQualification(study, () => worker);
    const qualification = qualifyNativeGeometryStudy(study, source, { deadlineMs: 0 });
    worker.onmessage?.({ data: { ok: true, qualification } } as MessageEvent);
    expect(await job.result).toEqual({ status: "report", qualification });
    expect(qualification.report.status).toBe("limit");
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it("cancels, ignores late replies and terminates an unresponsive worker", async () => {
    vi.useFakeTimers();
    const worker = mockWorker();
    const job = startNativeGeometryQualification(study, () => worker);
    job.cancel();
    worker.onmessage?.({ data: { ok: true, qualification: qualifyNativeGeometryStudy(study, source, { deadlineMs: 0 }) } } as MessageEvent);
    expect((await job.result).status).toBe("cancelled");
    expect(worker.terminate).toHaveBeenCalledOnce();
    const hung = mockWorker();
    const timeout = startNativeGeometryQualification(study, () => hung);
    await vi.advanceTimersByTimeAsync(NATIVE_GEOMETRY_QUALIFICATION_TIMEOUT_MS + 2_000);
    expect((await timeout.result).status).toBe("timeout");
    expect(hung.terminate).toHaveBeenCalledOnce();
  });

  it("rejects unrelated results and unavailable workers", async () => {
    const worker = mockWorker();
    const job = startNativeGeometryQualification(study, () => worker);
    worker.onmessage?.({ data: { ok: true, qualification: { report: { studyHash: "other" } } } } as MessageEvent);
    expect((await job.result).status).toBe("failed");
    expect(worker.terminate).toHaveBeenCalledOnce();
    const absent = startNativeGeometryQualification(study, () => { throw Error("unavailable"); });
    expect((await absent.result).status).toBe("failed");
  });

  it("uses the same deadline and exact scientific report if the desktop worker never acknowledges startup", async () => {
    vi.useFakeTimers();
    const worker = mockWorker();
    const expected = qualifyNativeGeometryStudy(study, source);
    const fallback = vi.fn(() => expected);
    const job = startNativeGeometryQualification(study, () => worker, fallback);
    const request = worker.postMessage.mock.calls[0]![0];
    await vi.advanceTimersByTimeAsync(NATIVE_GEOMETRY_WORKER_STARTUP_MS + 1);
    expect(fallback).toHaveBeenCalledExactlyOnceWith(study, request.deadlineMs);
    expect(await job.result).toEqual({ status: "report", qualification: expected });
    expect(worker.terminate).toHaveBeenCalledOnce();
    worker.onmessage?.({ data: { ok: false, error: "stale" } } as MessageEvent);
    expect(await job.result).toEqual({ status: "report", qualification: expected });
  });

  it("does not start a duplicate calculation after worker acknowledgement, even for a limited report", async () => {
    vi.useFakeTimers();
    const worker = mockWorker();
    const fallback = vi.fn();
    const job = startNativeGeometryQualification(study, () => worker, fallback);
    worker.onmessage?.({ data: { started: true } } as MessageEvent);
    await vi.advanceTimersByTimeAsync(NATIVE_GEOMETRY_WORKER_STARTUP_MS + 1);
    expect(fallback).not.toHaveBeenCalled();
    const qualification = qualifyNativeGeometryStudy(study, source, { deadlineMs: 0 });
    worker.onmessage?.({ data: { ok: true, qualification } } as MessageEvent);
    expect(await job.result).toEqual({ status: "report", qualification });
    expect(fallback).not.toHaveBeenCalled();
  });

  it("cancels a scheduled fallback before it executes and does not retry worker errors after start", async () => {
    vi.useFakeTimers();
    const unavailable = mockWorker();
    const fallback = vi.fn();
    const job = startNativeGeometryQualification(study, () => unavailable, fallback);
    unavailable.onerror?.({ message: "startup blocked" } as ErrorEvent);
    job.cancel();
    await vi.runAllTimersAsync();
    expect((await job.result).status).toBe("cancelled");
    expect(fallback).not.toHaveBeenCalled();
    const started = mockWorker();
    const active = startNativeGeometryQualification(study, () => started, fallback);
    started.onmessage?.({ data: { started: true } } as MessageEvent);
    started.onerror?.({ message: "calculation failed" } as ErrorEvent);
    expect(await active.result).toEqual({ status: "failed", error: "calculation failed" });
    expect(fallback).not.toHaveBeenCalled();
  });

});
