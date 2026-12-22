import { nativeMeshConvergence } from "../../../packages/core/src/closedMeshReference";
import type { MeshInput } from "../../../packages/core/src/closedMesh";
import type { SectionVector } from "../../../packages/core/src/obliqueSection";
self.onmessage=({data}:{data:{mesh:MeshInput;normal:SectionVector}})=>{
  try {self.postMessage({rows:nativeMeshConvergence(data.mesh,data.normal)});}
  catch(e){self.postMessage({error:(e as Error).message});}
};
