import { closedMeshVolume, type MeshInput } from "../../../packages/core/src/closedMesh";
import type { SectionVector } from "../../../packages/core/src/obliqueSection";
self.onmessage = ({ data }: { data: { mesh: MeshInput; normal: SectionVector; slabs: number } }) => {
  try {
    self.postMessage({ report: closedMeshVolume(data.mesh, data.normal, data.slabs) });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
