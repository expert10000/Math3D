/// <reference lib="webworker" />
import { surfaceCurvatureOperation } from "../surfaceAnalysis/surfaceCurvatureOperation";
import type { SurfaceAnalysisWorkerMessage, SurfaceAnalysisWorkerRequest } from "./surfaceAnalysisWorkerTypes";
import { surfaceWorkerTransferBuffers } from "../surfaceAnalysis/workerTransfer";

const scope: DedicatedWorkerGlobalScope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = (event: MessageEvent<SurfaceAnalysisWorkerRequest>) => {
  const request = event.data;
  if (!request || request.type !== "compute-curvature") return;
  const send = (message: SurfaceAnalysisWorkerMessage) => scope.postMessage(message,
    message.type === "curvature-result" ? surfaceWorkerTransferBuffers(message.result) : []);
  const started = performance.now();
  try {
    send({ type: "progress", requestId: request.requestId, surfaceRevision: request.surfaceRevision, progress: 0.1, phase: "normalizing fields" });
    const result = surfaceCurvatureOperation.execute({ source: request.source, options: request.options });
    send({ type: "progress", requestId: request.requestId, surfaceRevision: request.surfaceRevision, progress: 0.9, phase: "publishing statistics" });
    send({ type: "curvature-result", requestId: request.requestId, surfaceRevision: request.surfaceRevision, result, computeTimeMs: performance.now() - started });
  } catch (error) {
    send({ type: "error", requestId: request.requestId, surfaceRevision: request.surfaceRevision, error: error instanceof Error ? error.message : String(error) });
  }
};
