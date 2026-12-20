import { inspectGraphVisit, type VisitRequest, inspectGraph2DFunctionRange, type Graph2DDocument,
  type Graph2DFunctionRangeInspection, type Graph2DFunctionRangeRequest } from "@math3d/core";

type Job = Readonly<{ document: Graph2DDocument; visit?:VisitRequest; request: Graph2DFunctionRangeRequest }>;
export type FunctionInspectorReply = Readonly<{ result: Graph2DFunctionRangeInspection }> | Readonly<{ error: string }>;

self.onmessage = ({ data }: MessageEvent<Job>) => {
  try {
    if(data.visit){ self.postMessage(inspectGraphVisit(data.document,data.visit)); return; }
    self.postMessage({ result: inspectGraph2DFunctionRange(data.document, data.request) } satisfies FunctionInspectorReply);
  } catch (error) {
    self.postMessage({ error: (error as Error).message } satisfies FunctionInspectorReply);
  }
};
