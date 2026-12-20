import {describe,it} from "vitest";
import assert from "node:assert/strict";
import {parseMathematicalExpression} from "../../../packages/core/src/mathematicalParser";
import {prepareMathematicalParametricMap,sampleMathematicalParametricRegularity,type ParametricAxis} from "../../../packages/core/src/mathematicalParametricDifferential";
import {createCurveDocument,serializeCurveDocument} from "../../../packages/core/src/curveDocument";
import {createSurfaceDocument,serializeSurfaceDocument} from "../../../packages/core/src/surfaceDocument";
import {prepareCurveDocumentDifferential,prepareSurfaceDocumentDifferential} from "../../../packages/core/src/mathematicalParametricDocuments";

const axis=(id:string,min=-Math.PI,max=Math.PI,periodic=false):ParametricAxis=>({id,min,max,periodic,includeMin:true,includeMax:true});
const plan=(expressions:string[],axes:ParametricAxis[])=>prepareMathematicalParametricMap({axes,components:expressions.map(source=>{
  const result=parseMathematicalExpression(source,axes.map(a=>({id:a.id,name:a.id})));
  assert.ok(result.ok);return result.ast;
})});
const near=(a:number,b:number,tolerance=1e-10)=>assert.ok(Math.abs(a-b)<=tolerance,`${a} vs ${b}`);
describe("MK-D01 shared parametric differential",()=>{
  it("evaluates the circle using each independent policy",()=>{
    const c=plan(["cos(t)","sin(t)"],[axis("t")]);
    for(const method of ["automatic","symbolic","finite-difference"] as const){
      const r=c.evaluate([.7],{method});assert.equal(r.status,"value",r.reason);assert.equal(r.regularity,"regular");
      assert.equal(r.exact,false);assert.equal(r.method,method);
      assert.ok(r.position&&r.tangents&&r.hessians&&r.unitTangents);
      const tol=method==="finite-difference"?1e-6:1e-10;
      near(r.position[0]!*r.tangents[0]![0]!+r.position[1]!*r.tangents[0]![1]!,0,tol);
      near(r.tangents[0]![0]!,-Math.sin(.7),tol);near(r.hessians[1]![0]![0]!,-Math.sin(.7),tol);
      assert.equal(!!r.differenceEvidence,method==="finite-difference");
    }
  });
  it("matches torus Jacobian and mixed second partials",()=>{
    const p=plan(["(3+cos(v))*cos(u)","(3+cos(v))*sin(u)","sin(v)"],[axis("u"),axis("v")]);
    for(const method of ["automatic","symbolic"] as const){
      const u=.4,v=.8,r=p.evaluate([u,v],{method});
      assert.equal(r.status,"value",r.reason);assert.equal(r.rankEstimate,2);assert.ok(r.jacobian&&r.hessians);
      near(r.jacobian[0]![0]!,-(3+Math.cos(v))*Math.sin(u));
      near(r.jacobian[1]![1]!,-Math.sin(v)*Math.sin(u));
      near(r.hessians[0]![0]![1]!,Math.sin(u)*Math.sin(v));
      near(r.hessians[0]![1]![0]!,r.hessians[0]![0]![1]!);
    }
  });
  it("flags both spherical poles in an ordered mask",()=>{
    const p=plan(["sin(v)*cos(u)","sin(v)*sin(u)","cos(v)"],[axis("u",0,2*Math.PI,true),axis("v",0,Math.PI)]);
    const grid=sampleMathematicalParametricRegularity(p,[5,3],{method:"automatic"});
    assert.equal(grid.status,"completed");assert.equal(grid.mask.length,15);
    assert.equal(grid.mask.filter(v=>v==="degenerate").length,10);
    assert.equal(grid.mask.filter(v=>v==="regular").length,5);
    for(const v of [0,Math.PI]){const r=p.evaluate([1,v],{method:"automatic"});assert.equal(r.rankEstimate,1);assert.equal(r.unitTangents,null);}
  });
  it("never normalizes a zero-speed tangent and does not invent a derivative at a cusp",()=>{
    const r=plan(["t^2","t^3"],[axis("t")]).evaluate([0],{method:"automatic"});
    assert.equal(r.status,"value",r.reason);assert.equal(r.regularity,"degenerate");assert.equal(r.unitTangents,null);
    const cusp=plan(["abs(t)","t"],[axis("t")]);
    assert.equal(cusp.evaluate([0],{method:"automatic"}).status,"undefined");
    assert.equal(cusp.evaluate([0],{method:"finite-difference"}).status,"unconverged");
  });
  it("honors domains, finite difference endpoints, cancellation and aggregate limits",()=>{
    const p=plan(["t","t^2"],[{...axis("t",0,1,true),includeMin:false}]);
    assert.equal(p.evaluate([0],{method:"automatic"}).status,"invalid");
    assert.equal(p.evaluate([1],{method:"finite-difference"}).status,"undefined");
    assert.equal(p.evaluate([.5],{method:"automatic"},{shouldCancel:()=>true}).status,"cancelled");
    const result=sampleMathematicalParametricRegularity(p,[9],{method:"automatic",maxEvaluations:2});
    assert.equal(result.status,"limit");assert.equal(result.mask.length,2);
    assert.ok(result.points[0]![0]!>0);
    assert.equal(sampleMathematicalParametricRegularity(p,[1025],{method:"automatic"}).status,"invalid");
  });
  it("does not erase original expression domain constraints",()=>{
    const p=plan(["t/t","t"],[axis("t")]);
    for(const method of ["automatic","symbolic","finite-difference"] as const){
      const r=p.evaluate([0],{method});assert.ok(r.status!=="value");assert.equal(r.regularity,"unresolved");
    }
  });
  it("supports three-dimensional curves with explicit fixed native bindings",()=>{
    const axes=[axis("t")],symbols=[{id:"t",name:"t"},{id:"r",name:"r"}];
    const components=["r*cos(t)","r*sin(t)","t"].map(source=>{
      const parsed=parseMathematicalExpression(source,symbols);assert.ok(parsed.ok);return parsed.ast;
    });
    const p=prepareMathematicalParametricMap({axes,components,bindings:{r:2}});
    const r=p.evaluate([.5],{method:"automatic"});assert.equal(r.status,"value",r.reason);
    assert.ok(r.tangents&&r.hessians);near(Math.hypot(...r.tangents[0]!),Math.sqrt(5));near(r.hessians[2]![0]![0]!,0);
    assert.equal(p.evaluate([.5],{method:"automatic",maxWork:1}).status,"limit");
  });
  it("preserves Curve identity and the legacy real logarithm dialect",()=>{
    const d=createCurveDocument({source:{representation:"parametric",dimension:2,domain:{parameter:"t",min:1,max:4,closed:false,periodic:false},
      units:{position:"m",parameter:"1",angle:"rad"},orientation:{},derivatives:{},definition:{familyId:"test",expressions:{x:"log(t)",y:"t"}},dependencies:[]}});
    const before=serializeCurveDocument(d),a=prepareCurveDocumentDifferential(d);assert.equal(a.status,"ready");assert.ok(a.status==="ready");
    const r=a.plan.evaluate([2],{method:"automatic"});assert.equal(r.status,"value",r.reason);assert.ok(r.jacobian);
    near(r.jacobian[0]![0]!,.5);assert.equal(r.source?.id,d.identity.id);assert.equal(r.source?.structuralHash,d.identity.structuralHash);
    assert.equal(serializeCurveDocument(d),before);
    assert.equal(prepareCurveDocumentDifferential({...d,source:{...d.source,representation:"bezier"}}).status,"unsupported");
  });
  it("GC-02 keeps opposite open ends independent on both surface axes",()=>{
    const d=createSurfaceDocument({source:{representation:"parametric",domain:{kind:"parameter",
      u:{min:0,max:1,includeMin:false},v:{min:0,max:1,includeMax:false}},units:{length:"m",angle:"rad"},
      orientation:{},definition:{familyId:"test",expressions:{x:"u",y:"v",z:"u*v"}},parameters:{},branchPolicy:null}});
    const a=prepareSurfaceDocumentDifferential(d);
    assert.ok(a.status==="ready");
    for(const point of [[0,.5],[.5,1]])assert.equal(a.plan.evaluate(point,{method:"automatic"}).status,"invalid");
    assert.equal(a.plan.evaluate([1,0],{method:"automatic"}).status,"value");
  });
  it("preserves Surface identity and refuses unresolved formula parameters",()=>{
    const d=createSurfaceDocument({source:{representation:"parametric",domain:{kind:"parameter",u:{min:-1,max:1},v:{min:-1,max:1}},units:{length:"m",angle:"rad"},
      orientation:{},definition:{familyId:"test",expressions:{x:"u",y:"v",z:"u*v"}},parameters:{},branchPolicy:null}});
    const before=serializeSurfaceDocument(d),a=prepareSurfaceDocumentDifferential(d);assert.ok(a.status==="ready");
    const r=a.plan.evaluate([.3,.4],{method:"automatic"});assert.equal(r.status,"value",r.reason);assert.ok(r.hessians);near(r.hessians[2]![0]![1]!,1);
    assert.equal(r.source?.revision,d.identity.revision);assert.equal(serializeSurfaceDocument(d),before);
    assert.equal(prepareSurfaceDocumentDifferential({...d,source:{...d.source,definition:{familyId:"test",expressions:{x:"R*u",y:"v",z:"0"}}}}).status,"unsupported");
  });
});
