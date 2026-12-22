import { diagnoseMeshGeometry, diagnoseMeshGeometryAdvanced } from "../../../packages/core/src/meshGeometry";
import type { MeshInput } from "../../../packages/core/src/closedMesh";

type Request = {
  mesh: MeshInput;
  budget: number;
  strategy: "legacy" | "bvh" | "sweep";
  containment: boolean;
};

self.onmessage = ({ data }: MessageEvent<Request>) => {
  try {
    const { mesh, budget, strategy, containment } = data;
    const report = strategy === "legacy"
      ? diagnoseMeshGeometry(mesh, budget)
      : diagnoseMeshGeometryAdvanced(mesh, { budget, strategy, containment });
    self.postMessage({ report });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
