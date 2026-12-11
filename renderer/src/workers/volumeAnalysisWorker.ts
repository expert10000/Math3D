/// <reference lib="webworker" />
import { executeVolumeAnalysis, executeVolumeScalarSummary, type VolumeAnalysisMessage, type VolumeAnalysisRequest } from "../volume/analysisWorker";

const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = (event: MessageEvent<VolumeAnalysisRequest>) => {
  const request = event.data;
  try {
    const execute = request.input.scope === "summary" ? executeVolumeScalarSummary : executeVolumeAnalysis;
    const packet = execute(request,message => scope.postMessage(message));
    const message: VolumeAnalysisMessage = { type: "result", requestId: request.requestId, packet };
    if (packet.scope === "full") scope.postMessage(message,packet.arrays.map(entry => entry.data.buffer as ArrayBuffer));
    else scope.postMessage(message);
  } catch (error) {
    scope.postMessage({ type: "error", requestId: request.requestId, message: error instanceof Error ? error.message : String(error) } satisfies VolumeAnalysisMessage);
  }
};
