import { analyzeGraph2DImproperIntegral, type Graph2DDocument,
  type Graph2DImproperIntegral, type Graph2DImproperSettings } from "@math3d/core";

type Job = Readonly<{ document: Graph2DDocument; objectId: string; settings: Graph2DImproperSettings }>;
export type ImproperReply = Readonly<{ result: Graph2DImproperIntegral }> | Readonly<{ error: string }>;

self.onmessage = ({ data }: MessageEvent<Job>) => {
  try { self.postMessage({ result: analyzeGraph2DImproperIntegral(data.document, data.objectId, data.settings) } satisfies ImproperReply); }
  catch (error) { self.postMessage({ error: (error as Error).message } satisfies ImproperReply); }
};
