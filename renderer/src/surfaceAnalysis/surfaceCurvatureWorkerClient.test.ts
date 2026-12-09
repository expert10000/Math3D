import { afterEach, describe, expect, it, vi } from "vitest";
import { createSurfaceCurvatureField } from "./surfaceCurvature";
import { copySurfaceCurvatureWorkerSource, runSurfaceCurvatureWorker, type SurfaceCurvatureWorker } from "./surfaceCurvatureWorkerClient";
import { surfaceWorkerTransferBuffers } from "./workerTransfer";
import type { SurfaceAnalysisWorkerRequest } from "../workers/surfaceAnalysisWorkerTypes";

const source = () => ({ sampleCount: 3, parameters: new Float64Array([0, 0, 1, 0, 2, 0]),
  positions: new Float64Array([0, 0, 0, 1, 0, 0, 2, 0, 0]),
  K: new Float32Array([.5, 2, 4.5]), H: new Float32Array([.75, 1.5, 2.25]),
  k1: new Float32Array([1, 2, 3]), k2: new Float32Array([.5, 1, 1.5]),
  degeneracyMask: new Uint8Array([0, 1, 0]), singularityMask: new Uint8Array([0, 0, 1]) });

class FakeWorker {
  onmessage: Worker["onmessage"] = null;
  onerror: Worker["onerror"] = null;
  onmessageerror: Worker["onmessageerror"] = null;
  terminate = vi.fn();
  postMessage = vi.fn();
  port() { return this as unknown as SurfaceCurvatureWorker; }
}

afterEach(() => vi.unstubAllGlobals());

describe("Surface curvature worker transport", () => {
  it("transfers one backing store for aliased views", () => {
    const values = new Float64Array([1, 2, 3, 4]);
    const payload = { first: values.subarray(0, 2), second: values.subarray(2) };
    const buffers = surfaceWorkerTransferBuffers(payload);
    expect(buffers).toHaveLength(1);
    const received = structuredClone(payload, { transfer: buffers });
    expect(received.first.buffer).toBe(received.second.buffer);
    expect([...received.first, ...received.second]).toEqual([1, 2, 3, 4]);
    expect(values.byteLength).toBe(0);
  });
  it("transfers dedicated copies and preserves viewer arrays, parameter coordinates and masks", async () => {
    const original = source(), worker = new FakeWorker();
    const metrics = vi.fn();
    worker.postMessage.mockImplementation((request: SurfaceAnalysisWorkerRequest, transfer: ArrayBuffer[]) => {
      const received = structuredClone(request, { transfer });
      expect(transfer.every(buffer => buffer.byteLength === 0)).toBe(true);
      expect([...received.source.parameters!]).toEqual([...original.parameters]);
      expect([...received.source.degeneracyMask!]).toEqual([0, 1, 0]);
      expect([...received.source.singularityMask!]).toEqual([0, 0, 1]);
      const field = createSurfaceCurvatureField(received.source);
      const message = structuredClone({ type: "curvature-result", requestId: "job", surfaceRevision: 4, result: field, computeTimeMs: 1 },
        { transfer: surfaceWorkerTransferBuffers(field) });
      queueMicrotask(() => worker.onmessage?.call(worker as unknown as Worker, { data: message } as MessageEvent));
    });
    const field = await runSurfaceCurvatureWorker({ requestId: "job", surfaceRevision: 4, source: original, options: {},
      signal: new AbortController().signal, createWorker: () => worker.port(), onMetrics: metrics });
    expect([...field.validityMask]).toEqual([1, 0, 0]);
    expect([...field.parameters]).toEqual([...original.parameters]);
    expect(original.K.byteLength).toBe(12);
    expect([...original.K]).toEqual([.5, 2, 4.5]);
    expect(metrics).toHaveBeenCalledWith(expect.objectContaining({ workerComputeMs: 1, transferredInputBytes: 222 }));
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(worker.onmessage).toBeNull();
  });

  it("rejects pre-cancellation without creating a worker or copying input", async () => {
    const controller = new AbortController(); controller.abort(); const createWorker = vi.fn();
    await expect(runSurfaceCurvatureWorker({ requestId: "job", surfaceRevision: 1, source: source(), options: {}, signal: controller.signal, createWorker }))
      .rejects.toMatchObject({ name: "AbortError" });
    expect(createWorker).not.toHaveBeenCalled();
  });

  it("terminates a worker even when its factory synchronously cancels the request", async () => {
    const worker = new FakeWorker(), controller = new AbortController();
    await expect(runSurfaceCurvatureWorker({ requestId: "job", surfaceRevision: 1, source: source(), options: {}, signal: controller.signal,
      createWorker: () => { controller.abort(); return worker.port(); } })).rejects.toMatchObject({ name: "AbortError" });
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(worker.postMessage).not.toHaveBeenCalled();
    expect(worker.onmessage).toBeNull();
  });

  it("does not reattach handlers if reading the source cancels preparation", async () => {
    const worker = new FakeWorker(), controller = new AbortController(), input = source();
    Object.defineProperty(input, "parameters", { get: () => { controller.abort(); return new Float64Array(6); } });
    await expect(runSurfaceCurvatureWorker({ requestId: "job", surfaceRevision: 1, source: input, options: {}, signal: controller.signal,
      createWorker: () => worker.port() })).rejects.toMatchObject({ name: "AbortError" });
    expect(worker.terminate).toHaveBeenCalledTimes(1); expect(worker.postMessage).not.toHaveBeenCalled();
    expect(worker.onmessage).toBeNull(); expect(worker.onerror).toBeNull();
  });

  it.each(["constructor", "post", "decode", "error", "abort"])("cleans up the %s failure route", async route => {
    const worker = new FakeWorker(), controller = new AbortController();
    const remove = vi.spyOn(controller.signal, "removeEventListener");
    if (route === "post") worker.postMessage.mockImplementation(() => { throw new Error("post failed"); });
    const promise = runSurfaceCurvatureWorker({ requestId: "job", surfaceRevision: 1, source: source(), options: {}, signal: controller.signal,
      createWorker: () => { if (route === "constructor") throw new Error("constructor failed"); return worker.port(); } });
    const rejected = expect(promise).rejects.toBeInstanceOf(Error);
    if (route === "decode") worker.onmessageerror?.call(worker as unknown as Worker, {} as MessageEvent);
    if (route === "error") worker.onerror?.call(worker as unknown as Worker, { message: "worker failed" } as ErrorEvent);
    if (route === "abort") controller.abort();
    await rejected;
    expect(remove).toHaveBeenCalledWith("abort", expect.any(Function));
    expect(worker.terminate).toHaveBeenCalledTimes(route === "constructor" ? 0 : 1);
    expect(worker.onmessage).toBeNull(); expect(worker.onmessageerror).toBeNull();
  });

  it("withholds mismatched and late messages, including a callback captured before cancellation", async () => {
    const worker = new FakeWorker(), controller = new AbortController(), progress = vi.fn(), metrics = vi.fn();
    const promise = runSurfaceCurvatureWorker({ requestId: "job", surfaceRevision: 2, source: source(), options: {}, signal: controller.signal,
      createWorker: () => worker.port(), onProgress: progress, onMetrics: metrics });
    const callback = worker.onmessage!;
    callback.call(worker as unknown as Worker, { data: { type: "progress", requestId: "old", surfaceRevision: 2, progress: .5 } } as MessageEvent);
    callback.call(worker as unknown as Worker, { data: { type: "progress", requestId: "job", surfaceRevision: 1, progress: .5 } } as MessageEvent);
    expect(progress).not.toHaveBeenCalled();
    const rejected = expect(promise).rejects.toMatchObject({ name: "AbortError" }); controller.abort(); await rejected;
    callback.call(worker as unknown as Worker, { data: { type: "curvature-result", requestId: "job", surfaceRevision: 2,
      result: createSurfaceCurvatureField(source()), computeTimeMs: 1 } } as MessageEvent);
    expect(metrics).not.toHaveBeenCalled(); expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it("executes the real worker entry and transfers every output buffer once", async () => {
    let listener: (event: MessageEvent<SurfaceAnalysisWorkerRequest>) => void = () => {};
    const messages: any[] = [];
    vi.stubGlobal("self", { set onmessage(value) { listener = value; },
      postMessage: (message: any, transfer: ArrayBuffer[]) => {
        expect(new Set(transfer).size).toBe(transfer.length);
        messages.push(structuredClone(message, { transfer }));
        expect(transfer.every(buffer => buffer.byteLength === 0)).toBe(true);
      } });
    await import("../workers/surfaceAnalysisWorker");
    listener({ data: { type: "compute-curvature", requestId: "real", surfaceRevision: 1,
      source: copySurfaceCurvatureWorkerSource(source()), options: {} } } as MessageEvent<SurfaceAnalysisWorkerRequest>);
    expect(messages.map(message => message.type)).toEqual(["progress", "progress", "curvature-result"]);
    expect(messages.at(-1).result.validDomainCount).toBe(1);
    expect(messages.at(-1).result.gaussianCurvature[0]).toBe(.5);
  }, 30_000);
});
