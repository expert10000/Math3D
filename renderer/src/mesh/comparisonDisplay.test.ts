import {expect,test} from "vitest";
import {DoubleSide,Ray,Vector3} from "three";
import {MeshBVH,type SerializedBVH} from "three-mesh-bvh";
import {buildComparisonTree,comparisonTierAt,exactComparisonGeometry,simplifyComparison,type ComparisonDisplay} from "./comparisonDisplayModel";

test("worker BVH preserves the original face index even when its traversal order changes",()=>{
  const positions=new Float32Array(24*9),indices=new Uint32Array(24*3);
  for(let face=0;face<24;face++){
    const x=(23-face)*2;
    positions.set([x,0,0,x+1,0,0,x,1,0],face*9);
    indices.set([face*3,face*3+1,face*3+2],face*3);
  }
  const input={positions,indices};
  const source=indices.slice();
  const packed=buildComparisonTree(input);
  const geometry=exactComparisonGeometry(input);
  const bvh=MeshBVH.deserialize({...packed.tree,index:indices} as SerializedBVH,geometry,{setIndex:false});
  expect(indices).toEqual(source);
  const hit=bvh.raycastFirst(new Ray(new Vector3(12.25,.25,1),new Vector3(0,0,-1)),DoubleSide);
  expect(hit?.faceIndex).toBe(17);
  expect(hit?.point.z).toBe(0);
});

test("interactive and settling tiers contain valid triangles, then restore exact geometry",async()=>{
  const width=30;
  const positions=new Float32Array((width+1)**2*3),indices=new Uint32Array(width**2*6);
  for(let y=0;y<=width;y++)for(let x=0;x<=width;x++){
    const v=y*(width+1)+x;
    positions.set([x,y,.08*Math.sin(x*.2)],v*3);
    if(x<width && y<width)indices.set([v,v+1,v+width+1,v+1,v+width+2,v+width+1],6*(y*width+x));
  }
  const input={positions,indices};
  const original=indices.slice();
  const preview=await simplifyComparison(input,300);
  expect(preview).toBeTruthy();
  expect(preview!.indices.every(i=>i<preview!.positions.length/3)).toBe(true);
  expect(preview!.normals.every(Number.isFinite)).toBe(true);
  expect(preview!.deviation).toBeLessThanOrEqual(.025);
  expect(indices).toEqual(original);
  const display:ComparisonDisplay={motion:{pointer:1,until:500},preview,balanced:preview,tree:buildComparisonTree(input).tree};
  expect(comparisonTierAt(display,400)).toBe("preview");
  display.motion.pointer=0;
  expect(comparisonTierAt(display,900)).toBe("balanced");
  expect(comparisonTierAt(display,1500)).toBe("full");
});
