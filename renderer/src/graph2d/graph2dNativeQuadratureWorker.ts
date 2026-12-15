import { integrateGraph2DNativeQuadrature, type Graph2DDocument, type MathematicalQuadratureSettings, type MathematicalQuadratureResult } from "@math3d/core";
export type QuadratureJob = Readonly<{ document: Graph2DDocument; objectId: string; settings: Omit<MathematicalQuadratureSettings, "domain"> }>;
export type QuadratureReply = Readonly<{ result: MathematicalQuadratureResult }> | Readonly<{ error: string }>;
self.onmessage = ({ data }: MessageEvent<QuadratureJob>) => {
  try { self.postMessage({ result: integrateGraph2DNativeQuadrature(data.document, data.objectId, data.settings, { deadlineMs: Date.now() + 1000 }) } satisfies QuadratureReply); }
  catch (error) { self.postMessage({ error: error instanceof Error ? error.message : "Native quadrature failed." } satisfies QuadratureReply); }
};
