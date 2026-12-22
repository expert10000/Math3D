import { diagnoseMeshGeometry } from "../../../packages/core/src/meshGeometry";
import type {MeshInput} from "../../../packages/core/src/closedMesh";
self.onmessage=({data}:{data:{mesh:MeshInput;budget:number}})=>{
  try{self.postMessage({report:diagnoseMeshGeometry(data.mesh,data.budget)});}
  catch(e){self.postMessage({error:(e as Error).message});}
};
