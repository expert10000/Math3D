import { analyzeGraph2DParameterPlane, analyzeGraph2DParameterPlaneSlice, analyzeGraph2DParameterSlice, analyzeGraph2DParameterSpace, type Graph2DDocument,
  type Graph2DParameterPlane, type Graph2DParameterPlaneRequest, type Graph2DParameterSlice, type Graph2DParameterSpaceRequest, type Graph2DParameterSpaceResult } from "@math3d/core";

export type ParameterSpaceJob = {
  document: Graph2DDocument;
  request: Graph2DParameterSpaceRequest;
  mode?: "line";
  value?: number;
} | { document: Graph2DDocument; request: Graph2DParameterPlaneRequest; mode: "plane"; value?: [number, number] };
export type ParameterSpaceReply =
  | { kind: "sweep"; result: Graph2DParameterSpaceResult }
  | { kind: "plane"; result: Graph2DParameterPlane }
  | { kind: "slice"; result: Graph2DParameterSlice }
  | { kind: "error"; message: string };

export function analyzeParameterSpaceJob(job: ParameterSpaceJob): ParameterSpaceReply {
  const { document, request } = job;
  try {
    if (job.mode === "plane") {
      return job.value
        ? { kind: "slice", result: analyzeGraph2DParameterPlaneSlice(document, job.request, ...job.value) }
        : { kind: "plane", result: analyzeGraph2DParameterPlane(document, job.request) };
    }
    return job.value === undefined
      ? { kind: "sweep", result: analyzeGraph2DParameterSpace(document, request) }
      : { kind: "slice", result: analyzeGraph2DParameterSlice(document, request, job.value) };
  } catch (error) {
    return { kind: "error", message: error instanceof Error ? error.message : String(error) };
  }
}

if (typeof document === "undefined" && typeof self !== "undefined") {
  self.addEventListener("message", (event: MessageEvent<ParameterSpaceJob>) => self.postMessage(analyzeParameterSpaceJob(event.data)));
}
