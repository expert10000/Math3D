import {describe,it} from "vitest";
import assert from "node:assert/strict";
import {parseMathematicalExpression} from "../../../packages/core/src/mathematicalParser";
import {prepareMathematicalParametricMap,type ParametricAxis,type ParametricDerivativeMethod} from "../../../packages/core/src/mathematicalParametricDifferential";
import {computeMathematicalSurfaceMetric,evaluateMathematicalSurfaceMetric,measureMathematicalSurfaceDirections,type MathematicalSurfaceVector3,type MathematicalSurfaceMetricResult} from "../../../packages/core/src/mathematicalSurfaceMetric";

const axis=(id:string,min=-Math.PI,max=Math.PI,periodic=false):ParametricAxis=>({id,min,max,periodic,includeMin:true,includeMax:true});
const axes=[axis("u"),axis("v")];
const plan=(expressions:string[],domain=axes)=>prepareMathematicalParametricMap({axes:domain,components:expressions.map(source=>{
  const result=parseMathematicalExpression(source,domain.map(a=>({id:a.id,name:a.id})));
  assert.ok(result.ok);return result.ast;
}),source:{kind:"native",id:"d02-fixture",revision:2,structuralHash:"fixture-d02"}});
const near=(a:number,b:number,tolerance=1e-10)=>assert.ok(Math.abs(a-b)<=tolerance*Math.max(1,Math.abs(b)),String(a)+" vs "+String(b));
const dot=(a:MathematicalSurfaceVector3,b:MathematicalSurfaceVector3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:MathematicalSurfaceVector3,b:MathematicalSurfaceVector3)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function regular(r:MathematicalSurfaceMetricResult){
  assert.equal(r.status,"value",r.reason+" "+r.diagnostics.join(","));
  assert.ok(r.firstFundamentalForm&&r.secondFundamentalForm&&r.metricTensor&&r.inverseMetric&&r.normal&&r.tangentFrame&&r.parameterTangents);
  assert.equal(r.exact,false);assert.equal(r.inverseStatus,"value");assert.ok(r.inverseResidualInfinity!==null);near(r.inverseResidualInfinity,0,1e-8);
  near(Math.hypot(...r.normal),1);near(dot(r.normal,r.parameterTangents[0]),0);near(dot(r.normal,r.parameterTangents[1]),0);
  near(dot(r.tangentFrame.tangentU,r.tangentFrame.tangentV),0);
  cross(r.tangentFrame.tangentU,r.tangentFrame.tangentV).forEach((w,i)=>near(w,r.normal![i]!));
  return {I:r.firstFundamentalForm,II:r.secondFundamentalForm,normal:r.normal,metric:r.metricTensor,inverse:r.inverseMetric};
}
describe("MK-D02 native surface metric and fundamental forms",()=>{
  it("calculates skew plane metric, inverse, determinant, area and second form across policies",()=>{
    const p=plan(["2*u+v","3*v","0"]);
    for(const method of ["automatic","symbolic","finite-difference"] as const){
      const r=evaluateMathematicalSurfaceMetric(p,[.2,.3],{method}),{I,II,inverse}=regular(r);
      const tol=method==="finite-difference"?1e-6:1e-10;
      near(I.E,4,tol);near(I.F,2,tol);near(I.G,10,tol);near(r.metricDeterminant!,36,tol);near(r.areaElement!,6,tol);
      near(II.e,0,tol);near(II.f,0,tol);near(II.g,0,tol);
      near(inverse[0][0],10/36,tol);near(inverse[0][1],-2/36,tol);near(inverse[1][1],4/36,tol);
      assert.equal(r.source?.revision,2);assert.equal(r.source?.structuralHash,"fixture-d02");assert.equal(r.method,method);
      assert.equal(!!r.differenceEvidence,method==="finite-difference");
    }
  });
  it("measures local lengths, inner product and angles with a non-orthogonal metric",()=>{
    const r=evaluateMathematicalSurfaceMetric(plan(["2*u+v","3*v","0"]),[0,0],{method:"automatic"});
    const m=measureMathematicalSurfaceDirections(r,[1,0],[0,1]);
    assert.equal(m.status,"value");near(m.firstLength!,2);near(m.secondLength!,Math.sqrt(10));near(m.innerProduct!,2);near(m.angleRadians!,Math.atan2(6,2));
    const a=measureMathematicalSurfaceDirections(r,[1,-1],[-1,1]);near(a.firstLength!,Math.sqrt(10));near(a.angleRadians!,Math.PI);
    const b=measureMathematicalSurfaceDirections(r,[0,0],[0,1]);assert.equal(b.status,"partial");assert.equal(b.firstLength,0);assert.equal(b.angleRadians,null);
    assert.equal(measureMathematicalSurfaceDirections(r,[NaN,0],[1,0]).status,"invalid");
  });
  it("matches the sphere with selected outward orientation",()=>{
    const p=plan(["2*sin(v)*cos(u)","2*sin(v)*sin(u)","2*cos(v)"],[axis("u",0,2*Math.PI,true),axis("v",0,Math.PI)]);
    const u=.4,v=.8,r=evaluateMathematicalSurfaceMetric(p,[u,v],{method:"automatic"},-1),{I,II,normal}=regular(r);
    near(I.E,4*Math.sin(v)**2);near(I.F,0);near(I.G,4);near(r.areaElement!,4*Math.sin(v));
    near(II.e,-2*Math.sin(v)**2);near(II.f,0);near(II.g,-2);
    assert.ok(r.position);r.position.forEach((value,i)=>near(normal[i]!,value/2));
  });
  it("matches cylinder first and second forms",()=>{
    const p=plan(["3*cos(u)","3*sin(u)","v"]);
    const r=evaluateMathematicalSurfaceMetric(p,[.6,.7],{method:"automatic"}),{I,II}=regular(r);
    near(I.E,9);near(I.F,0);near(I.G,1);near(II.e,-3);near(II.f,0);near(II.g,0);near(r.areaElement!,3);
  });
  it("matches torus at analytical inner and outer angles and an interior point",()=>{
    const p=plan(["(4+2*cos(v))*cos(u)","(4+2*cos(v))*sin(u)","2*sin(v)"]);
    for(const method of ["automatic","symbolic"] as const)for(const v of [0,.8,Math.PI]){
      const r=evaluateMathematicalSurfaceMetric(p,[.7,v],{method}),{I,II}=regular(r),a=4+2*Math.cos(v);
      near(I.E,a*a);near(I.F,0);near(I.G,4);near(r.areaElement!,2*a);near(r.metricDeterminant!,4*a*a);
      near(II.e,-a*Math.cos(v));near(II.f,0);near(II.g,-2);
    }
    const r=evaluateMathematicalSurfaceMetric(p,[.7,.8],{method:"finite-difference"}),{I,II}=regular(r);
    near(I.E,(4+2*Math.cos(.8))**2,1e-6);near(II.g,-2,1e-5);
  });
  it("reversing orientation flips normal/second form but not the metric or measurements",()=>{
    const p=plan(["u","v","u*v+u^2+2*v^2"]),d=p.evaluate([.3,.4],{method:"automatic"}),before=JSON.stringify(d);
    const a=computeMathematicalSurfaceMetric(d,1),b=computeMathematicalSurfaceMetric(d,-1);
    const A=regular(a),B=regular(b);
    near(B.II.e,-A.II.e);near(B.II.f,-A.II.f);near(B.II.g,-A.II.g);
    A.normal.forEach((w,i)=>near(B.normal[i]!,-w));
    assert.equal(JSON.stringify(a.metricTensor),JSON.stringify(b.metricTensor));assert.equal(JSON.stringify(a.inverseMetric),JSON.stringify(b.inverseMetric));
    assert.equal(a.areaElement,b.areaElement);
    assert.equal(JSON.stringify(measureMathematicalSurfaceDirections(a,[2,3],[3,2])),JSON.stringify(measureMathematicalSurfaceDirections(b,[2,3],[3,2])));
    assert.equal(JSON.stringify(d),before);
  });
  it("withholds normalization, inverse and second form at both sphere poles and collapsed maps",()=>{
    const sphere=plan(["sin(v)*cos(u)","sin(v)*sin(u)","cos(v)"],[axis("u",0,2*Math.PI,true),axis("v",0,Math.PI)]);
    for(const [p,point] of [[sphere,[.7,0]],[sphere,[.7,Math.PI]],[plan(["u+v","0","0"]),[.3,.4]],[plan(["0","0","0"]),[.3,.4]]] as const){
      const r=evaluateMathematicalSurfaceMetric(p,point,{method:"automatic"});
      assert.equal(r.status,"degenerate");assert.ok(r.metricTensor);assert.equal(r.normal,null);assert.equal(r.tangentFrame,null);
      assert.equal(r.secondFundamentalForm,null);assert.equal(r.inverseMetric,null);assert.equal(r.inverseStatus,"not-regular");
      assert.equal(measureMathematicalSurfaceDirections(r,[1,0],[0,1]).status,"unavailable");
    }
  });
  it("retains a stable positive cross-product determinant but withholds ill-conditioned Gram inverse",()=>{
    const r=evaluateMathematicalSurfaceMetric(plan(["u+v","0.00000001*v","0"]),[.1,.2],{method:"automatic"});
    assert.equal(r.regularity,"regular");assert.equal(r.status,"partial");assert.equal(r.inverseStatus,"ill-conditioned");assert.equal(r.inverseMetric,null);
    assert.ok(r.metricDeterminant!==null&&r.metricDeterminant>0);near(r.areaElement!,1e-8,1e-12);assert.ok(r.normal&&r.secondFundamentalForm);
  });
  it("withholds a numerically unresolved normal even if custom D01 rank tolerances admit it",()=>{
    const r=evaluateMathematicalSurfaceMetric(plan(["u+v","0.0000000000000001*v","0"]),[.1,.2],{method:"automatic",absoluteRankTolerance:1e-20,relativeRankTolerance:1e-18});
    assert.equal(r.regularity,"regular");assert.equal(r.status,"unresolved");assert.equal(r.reason,"normal-direction-numerically-unresolved");
    assert.equal(r.normal,null);assert.equal(r.inverseMetric,null);assert.equal(r.secondFundamentalForm,null);
  });
  it("does not confuse a determinant outside binary64 range with zero rank",()=>{
    for(const scale of ["1e100","1e-100"]){
      const r=evaluateMathematicalSurfaceMetric(plan([scale+"*u",scale+"*v","0"]),[0,0],{method:"automatic",absoluteRankTolerance:1e-110});
      assert.equal(r.regularity,"regular");assert.equal(r.status,"partial");assert.equal(r.metricDeterminant,null);
      assert.ok(r.areaElement!==null&&r.areaElement>0&&r.inverseMetric&&r.normal);assert.equal(r.inverseStatus,"value");
      assert.ok(r.diagnostics.includes("metric-determinant-unrepresentable"));
    }
  });
  it("propagates unavailable D01 results and rejects a curve or invalid orientation",()=>{
    const p=plan(["u","v","abs(u)"]);
    for(const method of ["automatic","finite-difference"] as ParametricDerivativeMethod[]){
      const r=evaluateMathematicalSurfaceMetric(p,[0,0],{method});assert.equal(r.status,"unavailable");assert.equal(r.normal,null);assert.equal(r.metricTensor,null);
      assert.ok(r.derivativeStatus!=="value");
    }
    const outside=evaluateMathematicalSurfaceMetric(p,[9,0],{method:"automatic"});assert.equal(outside.derivativeStatus,"invalid");
    const cancelled=evaluateMathematicalSurfaceMetric(p,[1,1],{method:"automatic"},1,{shouldCancel:()=>true});assert.equal(cancelled.derivativeStatus,"cancelled");
    const curve=plan(["cos(t)","sin(t)","t"],[axis("t")]);assert.equal(evaluateMathematicalSurfaceMetric(curve,[.3],{method:"automatic"}).status,"invalid");
    const d=p.evaluate([.3,.4],{method:"automatic"});assert.equal(computeMathematicalSurfaceMetric(d,0 as 1).status,"invalid");
    const unresolved=computeMathematicalSurfaceMetric({...d,regularity:"unresolved"});assert.equal(unresolved.status,"unresolved");assert.equal(unresolved.normal,null);
  });
});
