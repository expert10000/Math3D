import { computeSurfaceConvergence, type SurfaceConvergenceInput } from "../surfaceAnalysis/surfaceConvergence";
import type { SurfaceConvergencePayload } from "../surfaceAnalysis/contracts";

export type SurfaceConvergenceWorkerMessage =
  | { type: "progress"; complete: number }
  | { type: "result"; result: SurfaceConvergencePayload }
  | { type: "error"; message: string };

self.onmessage = ({ data }: MessageEvent<SurfaceConvergenceInput>) => {
  const post = (message: SurfaceConvergenceWorkerMessage) => self.postMessage(message);
  try {
    const result = computeSurfaceConvergence(data, (complete) => post({ type: "progress", complete }));
    post({ type: "result", result });
  } catch (error) {
    post({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};
