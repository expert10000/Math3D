import { solveGraph2DNativeRoot, type Graph2DDocument, type MathematicalRootSettings, type MathematicalRootResult } from "@math3d/core";
export type RootJob = Readonly<{ document: Graph2DDocument; objectId: string; settings: Omit<MathematicalRootSettings, "domain"> }>;
export type RootReply = Readonly<{ result: MathematicalRootResult }> | Readonly<{ error: string }>;
self.onmessage = ({ data }: MessageEvent<RootJob>) => {
  try { self.postMessage({ result: solveGraph2DNativeRoot(data.document, data.objectId, data.settings, { deadlineMs: Date.now() + 1000 }) } satisfies RootReply); }
  catch (error) { self.postMessage({ error: error instanceof Error ? error.message : "Native root search failed." } satisfies RootReply); }
};
