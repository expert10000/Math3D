import { sampleGraph2DCurveExtensions, type Graph2DCurveExtensionRequest } from "@math3d/core";

self.onmessage = ({ data }: MessageEvent<Graph2DCurveExtensionRequest>) => {
  try { self.postMessage(sampleGraph2DCurveExtensions(data)); }
  catch { self.postMessage(null); }
};
