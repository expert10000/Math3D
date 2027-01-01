import {BufferAttribute,BufferGeometry} from "three";
import {MeshoptSimplifier} from "meshoptimizer";
import {CENTER,MeshBVH,type MeshBVHOptions,type SerializedBVH} from "three-mesh-bvh";
import type {CameraSyncState} from "../components/SurfaceViewer";

export type ComparisonInput = {positions:Float32Array; indices:Uint32Array; normals?:Float32Array|null};
export type ComparisonTier = {positions:Float32Array; indices:Uint32Array; normals:Float32Array; deviation:number};
export type ComparisonTree = Pick<SerializedBVH,"roots"> & {indirectBuffer:Uint32Array|null};
export type ComparisonStage = {kind:"preview"|"balanced"; tier:ComparisonTier|null} |
  {kind:"exact"; tree:ComparisonTree; normals:Float32Array|null} | {kind:"error"; message:string};
export type ComparisonDisplay = {
  motion:{until:number; pointer:number; camera?:CameraSyncState|null}; preview?:ComparisonTier|null; balanced?:ComparisonTier|null;
  tree?:ComparisonTree; normals?:Float32Array|null; error?:string;
};
export function exactComparisonGeometry(input:ComparisonInput) {
  const mesh=new BufferGeometry();
  mesh.setAttribute("position",new BufferAttribute(input.positions,3));
  mesh.setIndex(new BufferAttribute(input.indices,1));
  return mesh;
}
export async function simplifyComparison(input:ComparisonInput,target:number):Promise<ComparisonTier|null> {
  if(input.indices.length<=target*3 || !MeshoptSimplifier.supported)return null;
  await MeshoptSimplifier.ready;
  const [optimized,deviation]=MeshoptSimplifier.simplify(input.indices,input.positions,3,target*3,0.025,["LockBorder"]);
  // Very fragmented topology can have too little collapsible geometry. Keep the exact scene in that case.
  if(optimized.length<3 || optimized.length>=input.indices.length*.8)return null;
  const [remap,vertices]=MeshoptSimplifier.compactMesh(optimized);
  const positions=new Float32Array(vertices*3);
  remap.forEach((newIndex,original)=>{
    if(newIndex===0xffffffff)return;
    const i=original*3,j=newIndex*3;
    positions[j]=input.positions[i];
    positions[j+1]=input.positions[i+1];
    positions[j+2]=input.positions[i+2];
  });
  const geometry=exactComparisonGeometry({positions,indices:optimized});
  geometry.computeVertexNormals();
  const normals=geometry.getAttribute("normal").array as Float32Array;
  geometry.dispose();
  return {positions,indices:optimized,normals,deviation};
}
export function buildComparisonTree(input:ComparisonInput) {
  const geometry=exactComparisonGeometry(input);
  const tree = new MeshBVH(geometry,{strategy:CENTER,indirect:true,maxLeafTris:12} as MeshBVHOptions);
  const packed=MeshBVH.serialize(tree,{cloneBuffers:false}) as SerializedBVH & ComparisonTree;
  let normals:Float32Array|null=null;
  if (!input.normals) {
    geometry.computeVertexNormals();
    normals=geometry.getAttribute("normal").array as Float32Array;
  }
  geometry.dispose();
  return {tree:{roots:packed.roots,indirectBuffer:packed.indirectBuffer},normals};
}
/** A view shares the group's motion deadline. Exact scientific reads always use the source BVH. */
export function comparisonTierAt(display:ComparisonDisplay, now:number) {
  if(display.error)return "full" as const;
  if ((display.motion.pointer || now<display.motion.until) && display.preview) return "preview" as const;
  if ((!display.tree || now<display.motion.until+850) && display.balanced) return "balanced" as const;
  if (!display.tree && display.preview) return "preview" as const;
  return "full" as const;
}
