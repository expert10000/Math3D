import process from "node:process";
import {SphereGeometry} from "three";
import {describe,it,expect} from "vitest";
import {prepareSurfaceDistanceBands,surfaceDistanceBands} from "./surfaceDistanceBands";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";
const grid=(n:number):SurfaceMeshData=>{
  const positions:number[]=[],indices:number[]=[];
  for(let y=0;y<=n;y++)for(let x=0;x<=n;x++)positions.push(x,y,0);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=y*(n+1)+x;indices.push(a,a+1,a+n+2,a,a+n+2,a+n+1);}
  return{positions:Float32Array.from(positions),indices:Uint32Array.from(indices)};
};
describe("Geometry triangle-interior distance bands",()=>{
  it("keeps face-interior sources continuous and exact within their source triangle",()=>{
    const mesh=grid(1),a=surfaceDistanceBands(mesh,[.2,.1,0],[.8,.1,0]);
    a.source.forEach((v,i)=>expect(v).toBeCloseTo([.2,.1,0][i],12));expect(a.length).toBeCloseTo(.6,12);
    expect(a.values[0]).toBeCloseTo(Math.hypot(.2,.1),12);expect(a.values[1]).toBeCloseTo(Math.hypot(.8,.1),12);
    const moved=surfaceDistanceBands(mesh,[.2001,.1,0],null);expect(Math.abs(moved.values[0]!-a.values[0]!)).toBeLessThan(.00011);
  });
  it.each(["balanced","fine"] as const)("keeps %s distances and the contour mesh independent of the destination",detail=>{
    const mesh=grid(1),source:[number,number,number]=[.8,.4,0];
    const sourceOnly=surfaceDistanceBands(mesh,source,null,detail,true);
    const withTarget=surfaceDistanceBands(mesh,source,[4/7,4/7,0],detail,true);
    expect(withTarget.values).toEqual(sourceOnly.values);
    expect(withTarget.contourMesh).toEqual(sourceOnly.contourMesh);
    expect(withTarget.path[0]).toEqual(withTarget.source);
    expect(withTarget.path.at(-1)).toEqual(withTarget.target);
  });
  it("reduces edge-direction bias and improves monotonically with edge refinement",()=>{
    const mesh=grid(6),a=surfaceDistanceBands(mesh,[0,0,0],null),b=surfaceDistanceBands(mesh,[0,0,0],null,"fine");
    let maxError=0;
    for(let i=0;i<a.values.length;i++){const x=i%7,y=Math.floor(i/7),exact=Math.hypot(x,y);expect(a.values[i]!).toBeGreaterThanOrEqual(exact-1e-10);expect(b.values[i]!).toBeLessThanOrEqual(a.values[i]!+1e-10);maxError=Math.max(maxError,(b.values[i]!-exact)/Math.max(1,exact));}
    expect(maxError).toBeLessThan(.025);
    const edgeOnly=4+2*Math.SQRT2;expect(a.values[2*7+6]!).toBeLessThan(edgeOnly*.98);
  });
  it("returns a folded route through its crossing point rather than a spatial chord",()=>{
    const mesh={positions:Float32Array.from([0,0,0,2,0,0,.65,.1,0,.85,0,.1]),indices:Uint32Array.from([0,1,2,1,0,3])};
    const source:[number,number,number]=[mesh.positions[6],mesh.positions[7],0],target:[number,number,number]=[mesh.positions[9],0,mesh.positions[11]];
    const uniform=surfaceDistanceBands(mesh,source,target,"fine",false,"uniform");
    const adaptive=surfaceDistanceBands(mesh,source,target,"fine");
    const expected=Math.hypot(target[0]-source[0],source[1]+target[2]);
    expect(adaptive.length).toBeCloseTo(expected,10);
    expect(adaptive.length!).toBeLessThan(uniform.length!);
    expect(adaptive.path.some(([x,y,z])=>Math.abs(x-(source[0]+target[0])/2)<1e-10&&Math.abs(y)+Math.abs(z)<1e-10)).toBe(true);
  });
  it("does not route through a missing region or disconnected component",()=>{
    const mesh={positions:Float32Array.from([-1,-1,0,1,-1,0,1,1,0,-1,1,0,-.25,-.25,0,.25,-.25,0,.25,.25,0,-.25,.25,0,4,0,0,5,0,0,4,1,0]),
      indices:Uint32Array.from([0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7,8,9,10])};
    const a=surfaceDistanceBands(mesh,[-.25,-.25,0],[.25,.25,0],"fine");expect(a.length).toBeCloseTo(1,10);expect(a.values.slice(8)).toEqual([null,null,null]);
    for(let i=1;i<a.path.length;i++){const mid=a.path[i].map((v,j)=>(v+a.path[i-1][j])/2);expect(Math.abs(mid[0])>=.25-1e-12||Math.abs(mid[1])>=.25-1e-12).toBe(true);}
  });
  it.each([1e-20,1e20])("preserves scale %s",scale=>{
    const mesh=grid(1);mesh.positions=Float32Array.from(mesh.positions,v=>v*scale);
    const result=surfaceDistanceBands(mesh,[0,0,0],[scale,scale,0]);expect(result.length!/scale).toBeCloseTo(Math.SQRT2,6);
  });
  it("approximates spherical distance while distinguishing its polyhedral shape error",()=>{
    const g=new SphereGeometry(1,32,16),mesh={positions:Float32Array.from(g.getAttribute("position").array),indices:Uint32Array.from(g.index!.array)};g.dispose();
    const source:[number,number,number]=[-1,0,0],index=8*33+8,a=surfaceDistanceBands(mesh,source,null),b=surfaceDistanceBands(mesh,source,null,"fine");
    expect(Math.abs(b.values[index]!-Math.PI/2)/(Math.PI/2)).toBeLessThan(.02);expect(b.values[index]!).toBeLessThanOrEqual(a.values[index]!+1e-10);
  });
  it("caps adaptive checks on larger high-detail meshes while retaining uniform routes",()=>{
    const mesh=grid(32),source:[number,number,number]=[.3,.7,0];
    const adaptive=surfaceDistanceBands(mesh,source,null,"fine");
    const uniform=surfaceDistanceBands(mesh,source,null,"fine",false,"uniform");
    expect(adaptive.crossingsLimited).toBe(true);
    expect(adaptive.crossingChecks).toBe(160000);
    expect(adaptive.nodes).toBe(uniform.nodes);
    expect(adaptive.links).toBeLessThanOrEqual(uniform.links);
    adaptive.values.forEach((value,i)=>expect(value!).toBeLessThanOrEqual(uniform.values[i]!+1e-10));
  });
  it("reuses a high-detail sphere source for ten preview paths with fresh-solve parity",()=>{
    const g=new SphereGeometry(1,32,16);
    const mesh={positions:Float32Array.from(g.getAttribute("position").array),indices:Uint32Array.from(g.index!.array)};g.dispose();
    const source:[number,number,number]=[-1,0,0];
    const targets=Array.from({length:10},(_,i)=>Array.from(mesh.positions.slice((6*33+2*i)*3,(6*33+2*i)*3+3)) as [number,number,number]);
    const prepared=prepareSurfaceDistanceBands(mesh,source,"fine",true);
    const cold:number[]=[],warm:number[]=[];
    for(const target of targets){
      let start=performance.now();const fresh=surfaceDistanceBands(mesh,source,target,"fine",true);cold.push(performance.now()-start);
      start=performance.now();const reused=prepared.query(target);warm.push(performance.now()-start);
      expect(reused.length).toBeCloseTo(fresh.length!,12);
      expect(reused.path).toEqual(fresh.path);
      expect(prepared.bands.contourMesh).toEqual(fresh.contourMesh);
    }
    // Report wall-clock time when requested. CI tests parity and rebuild count deterministically.
    if(process.env.MATH3D_MEASURE_KEEP_SOURCE==="1"){
      const median=(times:number[])=>times.sort((a,b)=>a-b)[Math.floor(times.length/2)];
      console.info({coldMs:median(cold),warmMs:median(warm),queries:targets.length});
    }
  },20000);
  it("bounds High detail work on larger surfaces",()=>{
    const result=surfaceDistanceBands(grid(80),[0,0,0],null,"fine");expect(result.reduced).toBe(true);expect(result.nodes).toBeLessThan(100000);expect(result.values.at(-1)).toBeCloseTo(Math.hypot(80,80),6);
  });
  it("withholds invalid topology and stale picks",()=>{
    expect(()=>surfaceDistanceBands(grid(1),[0,0,1],null)).toThrow("Pick it again");
    const mesh=grid(1);mesh.indices=Uint32Array.from([0,1,3,0,2,3]);expect(()=>surfaceDistanceBands(mesh,[0,0,0],null)).toThrow("manifold");
  });
});
