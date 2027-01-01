import {buildComparisonTree,simplifyComparison,type ComparisonInput,type ComparisonStage} from "../mesh/comparisonDisplayModel";
self.onmessage=async({data}:MessageEvent<ComparisonInput>)=>{
  const send=(stage:ComparisonStage, buffers:Transferable[]=[])=>self.postMessage(stage,{transfer:buffers});
  try {
    for(const [kind,target] of [["preview",8_000],["balanced",24_000]] as const){
      const tier=await simplifyComparison(data,target);
      send({kind,tier},tier ? [tier.indices.buffer,tier.positions.buffer,tier.normals.buffer] as ArrayBuffer[] : []);
    }
    const {tree,normals}=buildComparisonTree(data);
    send({kind:"exact",tree,normals},[...tree.roots,...(tree.indirectBuffer?[tree.indirectBuffer.buffer as ArrayBuffer]:[]),
      ...(normals?[normals.buffer as ArrayBuffer]:[])]);
  }catch(error){send({kind:"error",message:error instanceof Error?error.message:String(error)});}
};
