import { closedMeshVolume, type MeshInput } from "../../../packages/core/src/closedMesh";
import type { SectionVector } from "../../../packages/core/src/obliqueSection";
import { maxClosedArchiveBytes, parseClosedMesh, replayClosedMesh } from "../graph2d/closedMeshArchive";
import {replayMeshGeometryArchive} from "../graph2d/meshGeometryArchive";
import {replayMeshReferenceArchive} from "../graph2d/meshReferenceArchive";
self.onmessage = async ({ data }: { data: { mesh?: MeshInput; normal: SectionVector; slabs: number; file?:File; replay?:boolean;comparison?:boolean;geometric?:boolean; locked?:MeshInput } }) => {
  try {
    let mesh=data.mesh;
    if(data.file) {
      if(data.file.size>maxClosedArchiveBytes) throw Error("Oversized mesh file");
      const raw=await data.file.text();
      if(data.geometric) {self.postMessage({restored:replayMeshGeometryArchive(raw,data.locked)});return;}
      if(data.comparison) {self.postMessage({restored:replayMeshReferenceArchive(raw,data.locked)});return;}
      if(data.replay) {self.postMessage({restored:replayClosedMesh(raw,data.locked)});return;}
      mesh=parseClosedMesh(raw);
    }
    if(!mesh) throw Error("Missing indexed mesh");
    self.postMessage({mesh, report: closedMeshVolume(mesh, data.normal, data.slabs) });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
