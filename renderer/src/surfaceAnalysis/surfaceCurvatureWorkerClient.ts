import type { SurfaceCurvatureFieldPayload } from "./contracts";
import type { SurfaceCurvatureFieldSource, SurfaceCurvatureOptions } from "./surfaceCurvature";
import type { SurfaceAnalysisWorkerMessage, SurfaceAnalysisWorkerRequest } from "../workers/surfaceAnalysisWorkerTypes";
import { surfaceWorkerTransferBuffers } from "./workerTransfer";

export type SurfaceCurvatureWorkerMetrics = Readonly<{
  prepareMs: number;
  workerRoundTripMs: number;
  workerComputeMs: number;
  transferredInputBytes: number;
  receivedBufferBytes: number;
}>;

export type SurfaceCurvatureWorker = Pick<Worker, "onmessage" | "onerror" | "onmessageerror" | "postMessage" | "terminate">;

/** Copy viewer-owned arrays once, then transfer those copies rather than cloning them again. */
export function copySurfaceCurvatureWorkerSource(source: SurfaceCurvatureFieldSource): SurfaceCurvatureFieldSource {
  const values = (array: ArrayLike<number> | undefined) => array ? Float64Array.from(array) : undefined;
  const mask = (array: ArrayLike<number | boolean> | undefined) => array ? Uint8Array.from(array, value => Number(Boolean(value))) : undefined;
  return {
    sampleCount: source.sampleCount,
    parameters: values(source.parameters), positions: values(source.positions),
    K: values(source.K)!, H: values(source.H)!, k1: values(source.k1)!, k2: values(source.k2)!,
    d1: values(source.d1), d2: values(source.d2),
    validityMask: mask(source.validityMask), uncertaintyMask: mask(source.uncertaintyMask),
    degeneracyMask: mask(source.degeneracyMask), singularityMask: mask(source.singularityMask),
    umbilicMask: mask(source.umbilicMask), directionValidityMask: mask(source.directionValidityMask),
  };
}

export function runSurfaceCurvatureWorker(args: {
  requestId: string;
  surfaceRevision: number;
  source: SurfaceCurvatureFieldSource;
  options: SurfaceCurvatureOptions;
  signal: AbortSignal;
  onProgress?: (progress: number) => void;
  onMetrics?: (metrics: SurfaceCurvatureWorkerMetrics) => void;
  createWorker: () => SurfaceCurvatureWorker;
}): Promise<SurfaceCurvatureFieldPayload> {
  return new Promise((resolve, reject) => {
    let worker: SurfaceCurvatureWorker | undefined;
    let settled = false;
    const finish = (result: SurfaceCurvatureFieldPayload | null, error?: unknown) => {
      if (settled) return;
      settled = true;
      args.signal.removeEventListener("abort", abort);
      if (worker) {
        worker.onmessage = null; worker.onerror = null; worker.onmessageerror = null;
        worker.terminate();
      }
      if (error !== undefined) reject(error); else resolve(result!);
    };
    const abort = () => finish(null, new DOMException("Surface analysis cancelled.", "AbortError"));
    if (args.signal.aborted) { abort(); return; }
    args.signal.addEventListener("abort", abort, { once: true });
    try {
      const preparedAt = performance.now();
      worker = args.createWorker();
      if (settled) { worker.terminate(); return; }
      const request: SurfaceAnalysisWorkerRequest = { type: "compute-curvature", requestId: args.requestId,
        surfaceRevision: args.surfaceRevision, source: copySurfaceCurvatureWorkerSource(args.source), options: args.options };
      if (settled) return;
      const transfer = surfaceWorkerTransferBuffers(request.source);
      const transferredInputBytes = transfer.reduce((sum, buffer) => sum + buffer.byteLength, 0);
      const postedAt = performance.now();
      worker.onmessage = (event: MessageEvent<SurfaceAnalysisWorkerMessage>) => {
        if (settled || args.signal.aborted) return;
        const message = event.data;
        if (!message || message.requestId !== args.requestId || message.surfaceRevision !== args.surfaceRevision) return;
        try {
          if (message.type === "progress") { args.onProgress?.(message.progress); return; }
          if (message.type === "error") { finish(null, new Error(message.error)); return; }
          if (message.type !== "curvature-result") return;
          args.onMetrics?.({ prepareMs: postedAt - preparedAt, workerRoundTripMs: performance.now() - postedAt,
            workerComputeMs: message.computeTimeMs, transferredInputBytes,
            receivedBufferBytes: surfaceWorkerTransferBuffers(message.result).reduce((sum, buffer) => sum + buffer.byteLength, 0) });
          finish(message.result);
        } catch (error) { finish(null, error); }
      };
      worker.onerror = event => finish(null, new Error(event.message || "Surface Analysis worker failed."));
      worker.onmessageerror = () => finish(null, new Error("Surface Analysis worker response could not be decoded."));
      if (args.signal.aborted) { abort(); return; }
      worker.postMessage(request, transfer);
    } catch (error) { finish(null, error); }
  });
}
