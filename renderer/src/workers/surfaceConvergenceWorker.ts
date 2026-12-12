import { computeSurfaceConvergence, type SurfaceChartPatchMesh, type SurfaceConvergenceInput } from "../surfaceAnalysis/surfaceConvergence";
import type { SurfaceConvergencePayload } from "../surfaceAnalysis/contracts";

export type SurfaceConvergenceWorkerMessage =
  | { type: "progress"; complete: number }
  | { type: "result"; result: SurfaceConvergencePayload; patchMesh?: SurfaceChartPatchMesh }
  | { type: "error"; message: string };

self.onmessage = ({ data }: MessageEvent<SurfaceConvergenceInput>) => {
  const post = (message: SurfaceConvergenceWorkerMessage) => self.postMessage(message);
  try {
    let patchMesh: SurfaceChartPatchMesh | undefined;
    const result = computeSurfaceConvergence(data, (complete) => post({ type: "progress", complete }), mesh => { patchMesh = mesh; });
    post({ type: "result", result, patchMesh });
  } catch (error) {
    post({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};
