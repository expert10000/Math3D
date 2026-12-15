import {describe,it} from "vitest";
import assert from "node:assert/strict";
import {parseMathematicalExpression} from "../../../packages/core/src/mathematicalParser";
import {prepareMathematicalParametricMap,type ParametricAxis} from "../../../packages/core/src/mathematicalParametricDifferential";
import {computeMathematicalSurfaceMetric} from "../../../packages/core/src/mathematicalSurfaceMetric";
import {computeMathematicalSurfaceCurvature,mathematicalSurfaceCurvatureFromDifferential,type MathematicalSurfaceCurvatureResult} from "../../../packages/core/src/mathematicalSurfaceCurvature";
import {compareNativeSurfaceMeshCurvature,compareNativeSurfaceMeshRefinement} from "../surfaceAnalysis/nativeSurfaceCurvatureComparison";

const axis=(id:string,min=-Math.PI,max=Math.PI,periodic=false):ParametricAxis=>({id,min,max,periodic,includeMin:true,includeMax:true});
const plan=(expressions:string[],axes=[axis("u"),axis("v")])=>prepareMathematicalParametricMap({axes,components:expressions.map(source=>{
  const p=parseMathematicalExpression(source,axes.map(a=>({id:a.id,name:a.id})));assert.ok(p.ok);return p.ast;
}),source:{kind:"native",id:"d03-fixture",revision:3,structuralHash:"d03-fixture"}});
const near=(a:number,b:number,tolerance=1e-10)=>assert.ok(Math.abs(a-b)<=tolerance*Math.max(1,Math.abs(b)),String(a)+" vs "+String(b));
const dot=(a:readonly number[],b:readonly number[])=>a.reduce((s,v,i)=>s+v*b[i]!,0);
function scalar(r:MathematicalSurfaceCurvatureResult,K:number,H:number,k1:number,k2:number,tolerance=1e-10){
  assert.equal(r.status,"value",r.reason+" "+r.diagnostics.join(","));
  assert.ok(r.K!==null&&r.H!==null&&r.k1!==null&&r.k2!==null&&r.shapeOperator&&r.orthonormalShapeOperator);
  near(r.K,K,tolerance);near(r.H,H,tolerance);near(r.k1,k1,tolerance);near(r.k2,k2,tolerance);
  near(r.K,r.k1*r.k2,tolerance);near(r.H,(r.k1+r.k2)/2,tolerance);
}
describe("MK-D03 native surface curvature",()=>{
  it("plane is flat and umbilic, including a nonorthogonal chart",()=>{
    const p=plan(["2*u+v","3*v","0"]);
    for(const method of ["automatic","symbolic","finite-difference"] as const){
      const r=mathematicalSurfaceCurvatureFromDifferential(p.evaluate([.2,.3],{method}));
      if(method==="finite-difference"){
        assert.ok(r.K!==null&&r.H!==null);near(r.K,0,1e-6);near(r.H,0,1e-6);
      }else scalar(r,0,0,0,0);
      assert.equal(r.umbilic,true);assert.equal(r.principalDirections,null);
    }
  });
  it("sphere has constant Gaussian curvature, signed mean curvature and no preferred direction",()=>{
    const p=plan(["2*sin(v)*cos(u)","2*sin(v)*sin(u)","2*cos(v)"],[axis("u",0,2*Math.PI,true),axis("v",0,Math.PI)]);
    const d=p.evaluate([.4,.8],{method:"automatic"}),a=mathematicalSurfaceCurvatureFromDifferential(d,-1),b=mathematicalSurfaceCurvatureFromDifferential(d,1);
    scalar(a,.25,-.5,-.5,-.5);scalar(b,.25,.5,.5,.5);
    assert.equal(a.directionStatus,"umbilic");assert.equal(a.principalDirections,null);
    for(const v of [0,Math.PI]){const r=mathematicalSurfaceCurvatureFromDifferential(p.evaluate([1,v],{method:"automatic"}));assert.equal(r.status,"unavailable");assert.equal(r.K,null);}
  });
  it("cylinder principal directions are axial and azimuthal",()=>{
    const p=plan(["3*cos(u)","3*sin(u)","v"]),r=mathematicalSurfaceCurvatureFromDifferential(p.evaluate([.7,.3],{method:"automatic"}));
    scalar(r,0,-1/6,0,-1/3);assert.ok(r.principalDirections&&r.normal);near(Math.abs(r.principalDirections[0][2]),1);
    near(dot(r.principalDirections[0],r.principalDirections[1]),0);near(dot(r.principalDirections[1],r.normal),0);
    near(Math.hypot(...r.principalDirections[1]),1);assert.ok(r.eigenResidual!==null);near(r.eigenResidual,0);
  });
  it("torus agrees at outer, inner and interior regions with AD and symbolic policies",()=>{
    const p=plan(["(4+2*cos(v))*cos(u)","(4+2*cos(v))*sin(u)","2*sin(v)"]);
    for(const method of ["automatic","symbolic"] as const)for(const v of [0,.8,Math.PI]){
      const r=mathematicalSurfaceCurvatureFromDifferential(p.evaluate([.6,v],{method})),t=-Math.cos(v)/(4+2*Math.cos(v));
      scalar(r,Math.cos(v)/(2*(4+2*Math.cos(v))),(t-.5)/2,Math.max(t,-.5),Math.min(t,-.5));
    }
  });
  it("skew chart solves a non-symmetric coordinate shape operator via a symmetric tangent frame",()=>{
    const p=plan(["u+v","v","(u+v)^2-v^2"]),r=mathematicalSurfaceCurvatureFromDifferential(p.evaluate([0,0],{method:"automatic"}));
    scalar(r,-4,0,2,-2);assert.ok(r.shapeOperator&&r.principalDirections);
    assert.ok(Math.abs(r.shapeOperator[0][1]-r.shapeOperator[1][0])>1);
    near(Math.abs(r.principalDirections[0][0]),1);near(Math.abs(r.principalDirections[1][1]),1);
  });
  it("orientation reversal preserves Gaussian curvature, reverses signed scalars and swaps ordered directions",()=>{
    const d=plan(["u","v","u^2+2*v^2"]).evaluate([0,0],{method:"automatic"}),before=JSON.stringify(d);
    const a=mathematicalSurfaceCurvatureFromDifferential(d,1),b=mathematicalSurfaceCurvatureFromDifferential(d,-1);
    scalar(a,8,3,4,2);scalar(b,8,-3,-2,-4);
    assert.ok(a.principalDirections&&b.principalDirections);near(Math.abs(dot(a.principalDirections[0],b.principalDirections[1])),1);
    assert.equal(JSON.stringify(d),before);assert.equal(a.source?.revision,3);assert.equal(a.exact,false);
  });
  it("rejects unavailable or ill-conditioned D02 metric evidence",()=>{
    const p=plan(["u+v","0.00000001*v","0"]),m=computeMathematicalSurfaceMetric(p.evaluate([0,0],{method:"automatic"}));
    assert.equal(m.inverseStatus,"ill-conditioned");const r=computeMathematicalSurfaceCurvature(m);
    assert.equal(r.status,"unavailable");assert.equal(r.K,null);assert.equal(r.principalDirections,null);
    assert.equal(mathematicalSurfaceCurvatureFromDifferential(p.evaluate([9,0],{method:"automatic"})).status,"unavailable");
  });
  it("uses a stable small eigenvalue for an anisotropic shape",()=>{
    const p=plan(["u","v","u^2+0.000000000001*v^2"]),r=mathematicalSurfaceCurvatureFromDifferential(p.evaluate([0,0],{method:"automatic"}));
    scalar(r,4e-12,1+1e-12,2,2e-12);assert.ok(r.k2!==null&&r.k2>0);near(r.k2/(2e-12),1);
  });
});
describe("MK-D03 discrete mesh curvature comparison",()=>{
  it("aligns a plane grid per vertex, excludes its boundary and reports signed errors",()=>{
    const p=plan(["u","v","0"]),r=compareNativeSurfaceMeshCurvature(p,9,{method:"automatic"});
    assert.equal(r.status,"completed",r.reason);assert.equal(r.compared,49);assert.equal(r.cells.length,81);
    assert.equal(r.vertexCount,81);assert.equal(r.faceCount,128);assert.equal(r.cells.filter(c=>c.status==="boundary").length,32);
    assert.ok(r.K&&r.H);near(r.K.rmse,0,1e-8);near(r.H.rmse,0,1e-8);
    assert.equal(r.source?.revision,3);assert.equal(r.errorConvention,"aligned-discrete-minus-native");
    assert.ok(r.cells.every((c,i)=>c.vertexIndex===i));assert.equal(r.alignment,"same-parameter-vertex");
    assert.ok(r.mesh);assert.equal(r.mesh.positions.length,243);assert.equal(r.mesh.vertexToCell[40],40);assert.equal(r.mesh.indices.length,384);
  });
  it("reconciles opposite Mesh/native signs for outward cylinder and its flipped orientation",()=>{
    const p=plan(["2*cos(u)","2*sin(u)","v"],[axis("u",-1,1),axis("v",-1,1)]);
    const a=compareNativeSurfaceMeshCurvature(p,17,{method:"automatic"},1),b=compareNativeSurfaceMeshCurvature(p,17,{method:"automatic"},-1);
    assert.equal(a.status,"completed",a.reason);assert.equal(b.status,"completed",b.reason);
    const x=a.cells[17*8+8]!,y=b.cells[17*8+8]!;
    near(x.nativeH!,-.25);near(y.nativeH!,.25);
    assert.ok(x.meshHAligned!<0&&y.meshHAligned!>0);near(x.meshHAligned!,-y.meshHAligned!);near(x.errorH!,-y.errorH!);
    near(a.H!.rmse,0,.03);near(a.K!.rmse,0,.03);
  });
  it("compares nested torus grids on the same interior UV samples without requiring monotone convergence",()=>{
    const p=plan(["(3+cos(v))*cos(u)","(3+cos(v))*sin(u)","sin(v)"],[axis("u",-1,1),axis("v",-1,1)]);
    const r=compareNativeSurfaceMeshRefinement(p,{method:"automatic"});
    assert.equal(r.coarse.status,"completed",r.coarse.reason);assert.ok(r.fine);assert.equal(r.fine.status,"completed",r.fine.reason);
    assert.equal(r.commonSamples,49);assert.ok(r.coarseCommonK&&r.fineCommonK&&r.coarseCommonH&&r.fineCommonH);
    assert.equal(r.coarseCommonK.count,r.fineCommonK.count);assert.ok(Number.isFinite(r.fineCommonK.rmse));
    const a=r.fine.cells[8*17+8]!;near(a.nativeK!,.25);near(a.nativeH!,-.625);
  });
  it("uses the same fixed interior chart under finite-difference refinement",()=>{
    const r=compareNativeSurfaceMeshRefinement(plan(["u","v","0"]),{method:"finite-difference"});
    assert.equal(r.coarse.status,"completed",r.coarse.reason);assert.ok(r.fine);assert.equal(r.fine.status,"completed",r.fine.reason);
    assert.ok(r.coarse.bounds);assert.ok(r.coarse.bounds[0][0]>-Math.PI);assert.ok(r.coarse.bounds[0][1]<Math.PI);
    assert.equal(JSON.stringify(r.coarse.bounds),JSON.stringify(r.fine.bounds));assert.equal(r.commonSamples,49);
  });
  it("retains masks and withholds partial/cancelled or singular samples rather than filling zero",()=>{
    const p=plan(["u","v","u/u"],[axis("u",-1,1),axis("v",-1,1)]);
    const r=compareNativeSurfaceMeshCurvature(p,9,{method:"automatic"});
    assert.ok(r.status==="partial"||r.status==="unavailable");
    assert.equal(r.cells[4*9+4]!.status,"native-unavailable");assert.equal(r.cells[4*9+4]!.errorK,null);
    const c=compareNativeSurfaceMeshCurvature(p,9,{method:"automatic"},0 as 1);assert.equal(c.status,"invalid");
    const l=compareNativeSurfaceMeshCurvature(p,9,{method:"automatic",maxWork:1});assert.equal(l.status,"limit");assert.equal(l.compared,0);
    const cancel=compareNativeSurfaceMeshCurvature(p,9,{method:"automatic"},1,{shouldCancel:()=>true});
    assert.equal(cancel.status,"cancelled");assert.ok(cancel.cells.every(c=>c.status==="not-evaluated"));
    assert.equal(compareNativeSurfaceMeshCurvature(p,100,{method:"automatic"}).status,"invalid");
  });
});
