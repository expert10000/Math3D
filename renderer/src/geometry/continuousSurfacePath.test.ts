import {describe,it,expect} from "vitest";
import {prepareContinuousSurfacePath,completeContinuousSurfacePath,type PreparedContinuousPath} from "./continuousSurfacePath";
import {computeGeometryColorField} from "./surfaceColorFields";
import {DEFAULT_SURFACE_COLOR} from "./surfaceColorTypes";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";
const square:SurfaceMeshData={positions:Float32Array.from([0,0,0,1,0,0,1,1,0,0,1,0]),indices:Uint32Array.from([0,1,2,0,2,3])};
const response=(p:PreparedContinuousPath,points:number[][])=>({ok:true as const,method:"cgal-surface-shortest-path" as const,sourceIndex:0,source:p.request.sources[0],target:p.request.target,
  polyline:points.map(point=>point.map((v,i)=>(v-p.origin[i])/p.scale)),length:points.slice(1).reduce((sum,q,i)=>sum+Math.hypot(...q.map((v,j)=>v-points[i][j])),0)/p.scale});
const field=(mesh:SurfaceMeshData,source:[number,number,number],target:[number,number,number])=>computeGeometryColorField({sourceId:"mesh",sourceRevision:1,object:null,mesh,colorBy:{...DEFAULT_SURFACE_COLOR,mode:"distance",sourcePoint:source,targetPoint:target,contours:false}});
describe("Geometry continuous triangle-surface paths",()=>{
  it("keeps face-interior endpoints and accepts a continuous plane path across a diagonal",()=>{
    const source:[number,number,number]=[.1,.8,0],target:[number,number,number]=[.9,.2,0],p=prepareContinuousSurfacePath(square,source,target);
    p.source.forEach((v,i)=>expect(v).toBeCloseTo(source[i],12));expect(p.request.sources[0].sourceKind).toBe("selected-point");
    const result=completeContinuousSurfacePath(field(square,source,target),p,response(p,[target,source]));
    expect(result.coloring!.pathLength).toBeCloseTo(1,10);expect(result.coloring!.path[0][0]).toBeCloseTo(.1,10);
    expect(result.coloring!.continuousPath?.status).toBe("ready");expect(result.method).toContain("graph-approximation");
  });
  it("validates a folded path rather than accepting its straight spatial chord",()=>{
    const mesh={positions:Float32Array.from([0,0,0,1,0,0,0,1,0,0,0,1]),indices:Uint32Array.from([0,1,2,1,0,3])};
    const a:[number,number,number]=[.25,.5,0],b:[number,number,number]=[.25,0,.5],p=prepareContinuousSurfacePath(mesh,a,b),base=field(mesh,a,b);
    expect(completeContinuousSurfacePath(base,p,response(p,[a,[.25,0,0],b])).coloring!.pathLength).toBeCloseTo(1,10);
    expect(completeContinuousSurfacePath(base,p,response(p,[a,b])).coloring!.continuousPath?.status).toBe("unavailable");
  });
  it("respects a trimmed-away square hole and rejects a shortcut through it",()=>{
    const mesh={positions:Float32Array.from([-1,-1,0,1,-1,0,1,1,0,-1,1,0,-.25,-.25,0,.25,-.25,0,.25,.25,0,-.25,.25,0]),
      indices:Uint32Array.from([0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7])};
    const a:[number,number,number]=[-.75,0,0],b:[number,number,number]=[.75,0,0],p=prepareContinuousSurfacePath(mesh,a,b),base=field(mesh,a,b);
    const valid=completeContinuousSurfacePath(base,p,response(p,[a,[-.25,.25,0],[.25,.25,0],b]));
    expect(valid.coloring!.pathLength).toBeCloseTo(Math.sqrt(1.25)+.5,9);
    expect(completeContinuousSurfacePath(base,p,response(p,[a,b])).coloring!.continuousPath?.status).toBe("unavailable");
  });
  it.each([1e-20,1e20])("normalizes mesh geometry at scale %s",scale=>{
    const mesh={...square,positions:Float32Array.from(Array.from(square.positions,v=>v*scale))};
    const a:[number,number,number]=[.1*scale,.8*scale,0],b:[number,number,number]=[.9*scale,.2*scale,0],p=prepareContinuousSurfacePath(mesh,a,b);
    const result=completeContinuousSurfacePath(field(mesh,a,b),p,response(p,[p.source,p.target]));expect(result.coloring!.pathLength!/scale).toBeCloseTo(1,5);
  });
  it("accepts a zero-length coincident pick and clears disconnected preview paths",()=>{
    const a:[number,number,number]=[.2,.3,0],p=prepareContinuousSurfacePath(square,a,a),base=field(square,a,a);
    expect(completeContinuousSurfacePath(base,p,response(p,[a])).coloring!.pathLength).toBe(0);
    const disconnected=completeContinuousSurfacePath(base,p,{ok:false,error:"disconnected",disconnected:true});
    expect(disconnected.coloring!.path).toEqual([]);expect(disconnected.coloring!.pathLength).toBeNull();
  });
  it("rejects stale points, inconsistent topology and malformed native responses",()=>{
    expect(()=>prepareContinuousSurfacePath(square,[0,0,1],[1,1,0])).toThrow("Pick it again");
    expect(()=>prepareContinuousSurfacePath({...square,indices:Uint32Array.from([0,1,2,0,3,2])},[0,0,0],[1,1,0])).toThrow("manifold");
    const p=prepareContinuousSurfacePath(square,[0,0,0],[1,1,0]),base=field(square,[0,0,0],[1,1,0]);
    expect(completeContinuousSurfacePath(base,p,{...response(p,[[0,0,0],[1,1,0]]),length:NaN}).coloring!.continuousPath?.status).toBe("unavailable");
    expect(completeContinuousSurfacePath(base,p,{ok:false,error:"missing helper"}).coloring!.continuousPath?.message).toContain("sampled surface-graph preview");
  });
});
