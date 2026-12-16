import {describe,it} from "vitest";
import assert from "node:assert/strict";
import {analyzeMathematicalSurfaceTopology as analyze} from "@math3d/core";

const disk={positions:[0,0,0,1,0,0,1,1,0,0,1,0],indices:[0,1,2,0,2,3]};
function ring(torus:boolean){
  const n=12,m=8,positions:number[]=[],indices:number[]=[];
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){
    const u=2*Math.PI*i/n,v=2*Math.PI*j/m,r=torus?3+Math.cos(v):1;
    positions.push(r*Math.cos(u),r*Math.sin(u),torus?Math.sin(v):j/(m-1));
  }
  for(let i=0;i<n;i++)for(let j=0;j<(torus?m:m-1);j++){
    const a=i*m+j,b=((i+1)%n)*m+j,c=i*m+(j+1)%m,d=((i+1)%n)*m+(j+1)%m;
    indices.push(a,b,d,a,d,c);
  }
  return {positions,indices};
}
function mobius(){
  const n=16,positions:number[]=[],indices:number[]=[];
  for(let i=0;i<n;i++)for(const t of [-.3,.3]){
    const u=2*Math.PI*i/n,r=2+t*Math.cos(u/2);positions.push(r*Math.cos(u),r*Math.sin(u),t*Math.sin(u/2));
  }
  for(let i=0;i<n;i++){
    const a=2*i,c=a+1,b=i===n-1?1:a+2,d=i===n-1?0:a+3;
    indices.push(a,b,d,a,d,c);
  }
  return {positions,indices};
}
describe("MK-D08 intrinsic piecewise-flat topology",()=>{
  it("verifies disk, sphere, cylinder, torus and Möbius band classification and Gauss–Bonnet",()=>{
    const tetra={positions:[1,1,1,-1,-1,1,-1,1,-1,1,-1,-1],indices:[0,2,1,0,1,3,0,3,2,1,2,3]};
    for(const [mesh,chi,b,orientable,genus] of [[disk,1,1,true,0],[tetra,2,0,true,0],[ring(false),0,2,true,0],
      [ring(true),0,0,true,1],[mobius(),0,1,false,null]] as const){
      const r=analyze(mesh);assert.equal(r.status,"completed",r.reason);assert.equal(r.eulerCharacteristic,chi);
      assert.equal(r.components.length,1);const c=r.components[0]!;
      assert.equal(c.boundaryLoops,b);assert.equal(c.orientable,orientable);assert.equal(c.genus,genus);
      assert.ok(Math.abs(c.gaussBonnetResidual)<1e-10);
      if(!orientable)assert.equal(c.crosscaps,1);
    }
    const p=analyze(disk).components[0]!;assert.ok(Math.abs(p.interiorAngleDefect)<1e-12);assert.ok(Math.abs(p.boundaryTurning-2*Math.PI)<1e-12);
  });
  it("distinguishes inconsistent input winding from intrinsic orientability",()=>{
    const r=analyze({...disk,indices:[0,1,2,0,3,2]});
    assert.equal(r.status,"completed");assert.equal(r.windingConflicts,1);assert.equal(r.components[0]!.orientable,true);
  });
  it("reports disconnected components independently",()=>{
    const r=analyze({positions:[...disk.positions,...disk.positions.map((p,i)=>i%3===0?p+3:p)],indices:[...disk.indices,...disk.indices.map(i=>i+4)]});
    assert.equal(r.status,"completed");assert.equal(r.components.length,2);assert.equal(r.eulerCharacteristic,2);
  });
  it("withholds classification for bow-tie vertex, nonmanifold edge, duplicates, degeneracy and unused vertices",()=>{
    const points=[...disk.positions,-1,0,0,0,-1,0];
    const bow=analyze({positions:points,indices:[0,1,2,0,2,3,0,4,5]});
    assert.equal(bow.status,"unsupported");assert.ok(bow.nonManifoldVertices>0);assert.equal(bow.eulerCharacteristic,null);
    assert.ok(analyze({positions:points,indices:[0,1,2,1,0,3,0,1,5]}).nonManifoldEdges>0);
    assert.equal(analyze({...disk,indices:[0,1,2,1,2,0]}).reason,"duplicate-triangle");
    assert.equal(analyze({positions:[0,0,0,1,0,0,2,0,0],indices:[0,1,2]}).reason,"degenerate-triangle");
    assert.equal(analyze({...disk,positions:[...disk.positions,2,2,2]}).reason,"not-a-pure-triangulated-2-manifold");
    assert.equal(analyze({...disk,indices:[0,1,99]}).status,"invalid");
  });
  it("honors limits, cancellation and deadline without publishing partial topology",()=>{
    assert.equal(analyze(disk,{shouldCancel:()=>true}).status,"cancelled");
    assert.equal(analyze(disk,{deadlineMs:0}).status,"limit");
    assert.equal(analyze({...disk,positions:new Float32Array(4097*3)}).status,"limit");
  });
});
