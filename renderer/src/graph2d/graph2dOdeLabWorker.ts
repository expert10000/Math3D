import { analyzeGraph2DOdeLab, type Graph2DDocument, type Graph2DOdeLabRequest, type Graph2DOdeLabResult } from "@math3d/core";

export type OdeLabJob = { document: Graph2DDocument; request: Graph2DOdeLabRequest };
export type OdeLabReply = { result: Graph2DOdeLabResult } | { error: string };

self.addEventListener("message", (event: MessageEvent<OdeLabJob>) => {
  const { document, request } = event.data;
  try { self.postMessage({ result: analyzeGraph2DOdeLab(document, request) } satisfies OdeLabReply); }
  catch (error) { self.postMessage({ error: error instanceof Error ? error.message : String(error) } satisfies OdeLabReply); }
});
