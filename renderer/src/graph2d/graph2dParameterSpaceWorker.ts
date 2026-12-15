import { analyzeGraph2DParameterSlice, analyzeGraph2DParameterSpace, type Graph2DDocument,
  type Graph2DParameterSlice, type Graph2DParameterSpaceRequest, type Graph2DParameterSpaceResult } from "@math3d/core";

export type ParameterSpaceJob = {
  document: Graph2DDocument;
  request: Graph2DParameterSpaceRequest;
  value?: number;
};
export type ParameterSpaceReply =
  | { kind: "sweep"; result: Graph2DParameterSpaceResult }
  | { kind: "slice"; result: Graph2DParameterSlice }
  | { kind: "error"; message: string };

self.addEventListener("message", (event: MessageEvent<ParameterSpaceJob>) => {
  const { document, request, value } = event.data;
  let reply: ParameterSpaceReply;
  try {
    reply = value === undefined
      ? { kind: "sweep", result: analyzeGraph2DParameterSpace(document, request) }
      : { kind: "slice", result: analyzeGraph2DParameterSlice(document, request, value) };
  } catch (error) {
    reply = { kind: "error", message: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(reply);
});
