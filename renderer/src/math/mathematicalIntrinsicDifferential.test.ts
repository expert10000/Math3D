import {describe,it} from "vitest";
import assert from "node:assert/strict";
import {parseMathematicalExpression} from "../../../packages/core/src/mathematicalParser";
import {prepareMathematicalParametricMap,type ParametricAxis,type ParametricDifferentialPlan} from "../../../packages/core/src/mathematicalParametricDifferential";
import {computeMathematicalIntrinsicConnection,prepareMathematicalIntrinsicField,compareMathematicalIntrinsicCoordinates,type IntrinsicFieldResult} from "../../../packages/core/src/mathematicalIntrinsicDifferential";
import {solveMathematicalSurfaceGeodesic} from "../../../packages/core/src/mathematicalSurfaceGeodesic";
const axis=(id:string,min=-3,max=3):ParametricAxis=>({id,min,max,includeMin:true,includeMax:true,periodic:false});
const axes=[axis("u"),axis("v")],sphereAxes=[axis("u",-Math.PI,Math.PI),axis("v",0,Math.PI)];
const asts=(expressions:string[],domain:readonly ParametricAxis[])=>expressions.map(s=>{const p=parseMathematicalExpression(s,domain.map(a=>({id:a.id,name:a.id})));assert.ok(p.ok);return p.ast;});
const surface=(expressions:string[],domain=axes)=>prepareMathematicalParametricMap({axes:domain,components:asts(expressions,domain),source:{kind:"native",id:"d05-fixture",revision:5,structuralHash:"d05-fixture"}});
const plane=()=>surface(["u","v","0"]);
const sphere=()=>surface(["2*sin(v)*cos(u)","2*sin(v)*sin(u)","2*cos(v)"],sphereAxes);
const cylinder=()=>surface(["3*cos(u)","3*sin(u)","v"]);
const torus=()=>surface(["(4+2*cos(v))*cos(u)","(4+2*cos(v))*sin(u)","2*sin(v)"]);
const field=(p:ParametricDifferentialPlan,kind:"scalar"|"vector",expressions:string[])=>prepareMathematicalIntrinsicField(p,{kind,components:asts(expressions,p.axes)});
const near=(a:number,b:number,tolerance=1e-10)=>assert.ok(Math.abs(a-b)<=tolerance*Math.max(1,Math.abs(b)),String(a)+" vs "+String(b));
const tuple=(a:readonly number[]|null,b:readonly number[],tolerance=1e-10)=>{assert.ok(a);assert.equal(a.length,b.length);a.forEach((v,i)=>near(v,b[i]!,tolerance));};
const regular=(r:IntrinsicFieldResult)=>{assert.equal(r.status,"value",r.reason);assert.ok(r.connection?.christoffel);near(r.connection.metricCompatibilityResidual!,0,1e-8);near(r.connection.torsionResidual!,0);return r.connection.christoffel;};
const zeros=[[[0,0],[0,0]],[[0,0],[0,0]]] as const;
describe("MK-D05 intrinsic differential operators",()=>{
  it("calculates skew-plane gradient and Laplacian with nonorthogonal metric",()=>{
    const r=field(surface(["2*u+v","3*v","0"]),"scalar",["(2*u+v)^2+9*v^2"]).evaluate([.5,.4]);
    const g=regular(r);tuple(g.flat(2),zeros.flat(2));tuple(r.ambientGradient,[2.8,2.4,0]);near(r.laplaceBeltrami!,4);assert.equal(r.connection?.source?.revision,5);
  });
  it("verifies sphere Christoffel symbols, eigenfunction and vector divergence",()=>{
    const v=.8,r=field(sphere(),"scalar",["cos(v)"]).evaluate([.4,v]),g=regular(r);
    near(g[0][0][1],Math.cos(v)/Math.sin(v));near(g[0][1][0],g[0][0][1]);near(g[1][0][0],-Math.sin(v)*Math.cos(v));near(r.laplaceBeltrami!,-Math.cos(v)/2);
    const vector=field(sphere(),"vector",["0","sin(v)"]).evaluate([.4,v]);regular(vector);near(vector.divergence!,2*Math.cos(v));near(vector.covariantDerivative![0][0],Math.cos(v));
    near(vector.covariantDerivative![1][1],Math.cos(v));
  });
  it("treats cylinder intrinsic metric as flat, not Cartesian in parameter space",()=>{
    const r=field(cylinder(),"scalar",["u^2+v^2"]).evaluate([.4,.2]);const g=regular(r);
    tuple(g.flat(2),zeros.flat(2));near(r.laplaceBeltrami!,2/9+2);tuple(r.gradient,[.8/9,.4]);
  });
  it("qualifies torus connection at inner and outer regions and verifies Laplace–Beltrami",()=>{
    for(const v of [0,.8,2.9]){
      const r=field(torus(),"scalar",["cos(v)"]).evaluate([.5,v]),g=regular(r),a=4+2*Math.cos(v);
      near(g[0][0][1],-2*Math.sin(v)/a);near(g[1][0][0],a*Math.sin(v)/2);
      near(r.laplaceBeltrami!,(-Math.cos(v)+2*Math.sin(v)**2/a)/4);
    }
  });
  it("verifies metric compatibility through explicit connection and withstands orientation-independent plane chart",()=>{
    const r=computeMathematicalIntrinsicConnection(surface(["u^2","v+u","0"],[axis("u",.1,3),axis("v")]).evaluate([1,.3],{method:"automatic"}));
    assert.equal(r.status,"value");near(r.christoffel![0][0][0],1);near(r.christoffel![1][0][0],-1);near(r.metricCompatibilityResidual!,0);
  });
  it("verifies nonlinear coordinate changes for scalar and tangent-vector operators",()=>{
    const p=plane(),q=surface(["u*cos(v)","u*sin(v)","0"],[axis("u",.1,3),axis("v")]),a=1.4,b=.6,x=a*Math.cos(b),y=a*Math.sin(b);
    const J=[[Math.cos(b),-a*Math.sin(b)],[Math.sin(b),a*Math.cos(b)]] as const;
    const H=[[[0,-Math.sin(b)],[-Math.sin(b),-x]],[[0,Math.cos(b)],[Math.cos(b),-y]]] as const;
    const scalar=field(p,"scalar",["u^2+v^2"]).evaluate([x,y]),polar=field(q,"scalar",["u^2"]).evaluate([a,b]);
    assert.equal(compareMathematicalIntrinsicCoordinates(scalar,polar,J,H).status,"consistent");
    assert.equal(compareMathematicalIntrinsicCoordinates(scalar,polar,J,zeros).status,"inconsistent");
    const vector=field(p,"vector",["u","v"]).evaluate([x,y]),radial=field(q,"vector",["u","0"]).evaluate([a,b]);
    const comparison=compareMathematicalIntrinsicCoordinates(vector,radial,J,H);assert.equal(comparison.status,"consistent",JSON.stringify(comparison));near(radial.divergence!,2);
    assert.equal(compareMathematicalIntrinsicCoordinates(vector,radial,[[1,0],[0,0]],H).status,"unavailable");
    assert.equal(compareMathematicalIntrinsicCoordinates(vector,radial,[[1,0],[0,1]],H).status,"inconsistent");
  });
  it("withholds singular metric and invalid field derivatives; obeys work and cancellation",()=>{
    const f=field(sphere(),"scalar",["cos(v)"]);assert.equal(f.evaluate([0,0]).status,"unavailable");
    assert.equal(f.evaluate([0,1],{maxWork:1}).status,"limit");
    assert.equal(f.evaluate([0,1],{maxEvaluations:1}).status,"limit");
    assert.equal(f.evaluate([0,1],{}, {shouldCancel:()=>true}).status,"cancelled");
    assert.equal(field(plane(),"scalar",["1/u"]).evaluate([0,0]).status,"undefined");
    assert.equal(field(plane(),"scalar",["abs(u)"]).evaluate([0,0]).status,"undefined");
  });
});
describe("MK-D05 geodesic IVPs through shared C06 engine",()=>{
  const settings={method:"adaptive-rk4" as const,stepSize:.05,absoluteTolerance:1e-10,relativeTolerance:1e-9,stabilityCheck:false};
  it("matches straight plane geodesic in all three C06 methods",()=>{
    for(const method of ["euler","rk4","adaptive-rk4"] as const){
      const r=solveMathematicalSurfaceGeodesic(plane(),[.1,.2],[.4,-.3],0,1,{...settings,method});
      assert.equal(r.status,"completed",r.reason);tuple(r.trajectory.at(-1)!.position,[.5,-.1,0],1e-8);near(r.maxAbsoluteSpeedDrift!,0);assert.equal(r.ode.trajectory.length,r.trajectory.length);
    }
  });
  it("matches unfolded cylinder straight line and constant speed",()=>{
    const r=solveMathematicalSurfaceGeodesic(cylinder(),[.1,.2],[.4,.5],0,1,settings);
    assert.equal(r.status,"completed",r.reason);tuple(r.trajectory.at(-1)!.position,[3*Math.cos(.5),3*Math.sin(.5),.7],1e-8);
    near(r.initialSpeed!,1.3);near(r.maxRelativeSpeedDrift!,0,1e-8);
  });
  it("matches sphere great circle equator and meridian",()=>{
    for(const [initial,velocity,expected] of [[[.2,Math.PI/2],[.4,0],[.6,Math.PI/2]],[[.2,.7],[0,.4],[.2,1.1]]] as const){
      const r=solveMathematicalSurfaceGeodesic(sphere(),initial,velocity,0,1,settings);
      assert.equal(r.status,"completed",r.reason);tuple(r.trajectory.at(-1)!.parameters,expected,1e-8);near(r.maxRelativeSpeedDrift!,0,1e-8);
    }
  });
  it("matches a non-coordinate great circle and its constant speed",()=>{
    const r=solveMathematicalSurfaceGeodesic(sphere(),[0,Math.PI/2],[.3,.4],0,1,settings);
    assert.equal(r.status,"completed",r.reason);tuple(r.trajectory.at(-1)!.position,[2*Math.cos(.5),1.2*Math.sin(.5),-1.6*Math.sin(.5)],1e-7);near(r.maxRelativeSpeedDrift!,0,1e-7);
  });
  it("matches the torus outer equator geodesic",()=>{
    const r=solveMathematicalSurfaceGeodesic(torus(),[.2,0],[.5,0],0,1,settings);
    assert.equal(r.status,"completed",r.reason);tuple(r.trajectory.at(-1)!.position,[6*Math.cos(.7),6*Math.sin(.7),0],1e-8);near(r.maxRelativeSpeedDrift!,0,1e-8);
  });
  it("stops at domain boundary including Euler accepted endpoint; does not publish singular initial states",()=>{
    const p=surface(["u","v","0"],[axis("u",0,1),axis("v")]);
    const r=solveMathematicalSurfaceGeodesic(p,[.8,0],[1,0],0,1,{method:"euler",stepSize:.3,stabilityCheck:false});
    assert.equal(r.status,"unconverged");assert.equal(r.trajectory.length,1);assert.equal(r.ode.trajectory.length,1);
    const singular=solveMathematicalSurfaceGeodesic(sphere(),[0,0],[0,0],0,0,settings);assert.equal(singular.status,"unconverged");assert.equal(singular.trajectory.length,0);
    const cancelled=solveMathematicalSurfaceGeodesic(plane(),[0,0],[1,0],0,1,settings,{shouldCancel:()=>true});assert.equal(cancelled.status,"cancelled");
    const limited=solveMathematicalSurfaceGeodesic(plane(),[0,0],[1,0],0,1,{...settings,maxEvaluations:2});assert.equal(limited.status,"limit");assert.equal(limited.trajectory.length,1);
  });
});

import {inspectChartTransition} from "../../../packages/core/src/mathematicalIntrinsicDifferential";
it("retains a nonlinear transition and masks a polar singularity",()=>{
  const pull=surface(["u+v^2","v","0"]);
  const map=asts(["u+v^2","v"],axes);
  const r=inspectChartTransition(field(plane(),"scalar",["u^2+v^2"]),field(pull,"scalar",["(u+v^2)^2+v^2"]),
    [map[0],map[1]],[.3,.5]);
  assert.equal(r.status,"consistent",r.reason);
  assert.equal(r.map.H![0][1][1],2);
  const pole=field(sphere(),"scalar",["cos(v)"]);
  const id=asts(["u","v"],sphereAxes);
  const masked=inspectChartTransition(pole,pole,[id[0],id[1]],[0,0]);
  assert.equal(masked.status,"masked");
  assert.ok(masked.reason);
});
it("continues a helix on a checked seam and stops at unregistered or discontinuous edges",()=>{
  const domain=[{...axis("u",0,2*Math.PI),periodic:true,includeMax:false},axis("v")];
  const run=(p:ParametricDifferentialPlan,continuePeriodic=true)=>solveMathematicalSurfaceGeodesic(
    p,[6,0],[1,.5],0,1,{method:"rk4",stepSize:.1,continuePeriodic});
  const round=surface(["cos(u)","sin(u)","v"],domain);
  const r=run(round),last=r.trajectory.at(-1)!;
  assert.equal(r.status,"completed",r.reason);
  tuple(last.position,[Math.cos(7),Math.sin(7),.5]);
  tuple(last.velocity,[1,.5]);assert.deepEqual(last.turns,[1,0]);
  assert.equal(run(round,false).status,"unconverged");
  assert.match(run(surface(["u","v","0"],domain)).reason,/unqualified-periodic-seam/);
  assert.match(run(surface(["cos(u)","sin(u)","v"],domain.map(a=>({...a,periodic:false})))).reason,/chart-boundary/);
});
