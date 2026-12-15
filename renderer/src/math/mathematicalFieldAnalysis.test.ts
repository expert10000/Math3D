import {describe,it} from "vitest";
import assert from "node:assert/strict";
import {parseMathematicalExpression} from "../../../packages/core/src/mathematicalParser";
import {prepareMathematicalField,sampleMathematicalField,type MathematicalFieldAxis} from "../../../packages/core/src/mathematicalFieldAnalysis";
import {buildMathematicalFieldSlicePreview} from "../../../packages/core/src/mathematicalFieldSlicePreview";
import {prepareGraphDocumentField,prepareVectorField3DDocumentField} from "../../../packages/core/src/mathematicalFieldDocuments";
import {parseGraph2DExpression} from "../../../packages/core/src/graph2dExpression";
import {createGraph2DDocument,serializeGraph2DDocument} from "../../../packages/core/src/graph2dDocument";
import {createVectorField3DDocument,serializeVectorField3DDocument,vectorField3DExpression} from "../../../packages/core/src/vectorField3DDocument";

const axes=(n=3):MathematicalFieldAxis[]=>["x","y","z"].slice(0,n).map(id=>({id:id as MathematicalFieldAxis["id"],min:-3,max:3,includeMin:true,includeMax:true,unit:"m"}));
const plan=(kind:"scalar"|"vector",expressions:string[],domain=axes(),units?:string[])=>prepareMathematicalField({kind,axes:domain,components:expressions.map(source=>{
  const parsed=parseMathematicalExpression(source,domain.map(a=>({id:a.id,name:a.id})));assert.ok(parsed.ok);return parsed.ast;
}),componentUnits:units,source:{kind:"native",id:"d04-fixture",revision:4,structuralHash:"d04-fixture"}});
const near=(a:number,b:number,tolerance=1e-10)=>assert.ok(Math.abs(a-b)<=tolerance*Math.max(1,Math.abs(b)),String(a)+" vs "+String(b));
const tuple=(a:readonly number[]|null,b:readonly number[])=>{assert.ok(a);assert.equal(a.length,b.length);a.forEach((v,i)=>near(v,b[i]!));};
describe("MK-D04 native Cartesian field calculus",()=>{
  it("calculates 3D gradient, Hessian, directional derivative and Laplacian",()=>{
    const r=plan("scalar",["x^2+y^2+z^2"]).evaluate([1,2,-1],{direction:[3,4,0]});
    assert.equal(r.status,"value",r.reason);tuple(r.value,[6]);tuple(r.gradient,[2,4,-2]);assert.equal(r.laplacian,6);tuple(r.directionUnit,[.6,.8,0]);tuple(r.directionalDerivative,[4.4]);
    assert.ok(r.hessian);r.hessian.forEach((row,i)=>tuple(row,Array.from({length:3},(_,j)=>i===j?2:0)));
    tuple(r.curlOfGradient as readonly number[],[0,0,0]);assert.equal(r.criticalPoint?.classification,"not-critical");assert.equal(r.source?.revision,4);
  });
  it("verifies divergence and Jacobian of the identity vector field",()=>{
    const r=plan("vector",["x","y","z"]).evaluate([1,2,3],{direction:[1,0,0]});
    assert.equal(r.status,"value",r.reason);assert.equal(r.divergence,3);tuple(r.curl as readonly number[],[0,0,0]);tuple(r.directionalDerivative,[1,0,0]);
    assert.ok(r.jacobian);r.jacobian.forEach((row,i)=>tuple(row,Array.from({length:3},(_,j)=>i===j?1:0)));
    assert.equal(r.conservativeDiagnostic,"local-curl-consistent-with-zero");
  });
  it("calculates 2D scalar curl and 3D curl of rotation; no global conservative claim",()=>{
    const a=plan("vector",["-y","x"],axes(2)).evaluate([1,2]),b=plan("vector",["-y","x","0"]).evaluate([1,2,0]);
    assert.equal(a.curl,2);assert.equal(a.divergence,0);tuple(b.curl as readonly number[],[0,0,2]);assert.equal(b.divergence,0);
    assert.equal(a.conservativeDiagnostic,"local-nonzero-curl");assert.equal(b.conservativeDiagnostic,"local-nonzero-curl");
  });
  it("verifies curl of independently supplied gradient formulas vanishes",()=>{
    const scalar=plan("scalar",["x*y*z+x^2*y"]).evaluate([1,2,-1]);
    const v=plan("vector",["y*z+2*x*y","x*z+x^2","x*y"]).evaluate([1,2,-1]);
    tuple(scalar.gradient,v.value!);tuple(v.curl as readonly number[],[0,0,0]);assert.equal(v.divergence,scalar.laplacian);
  });
  it("classifies interior residual-qualified scalar critical point candidates by the Hessian",()=>{
    for(const [f,classification] of [["x^2+y^2","minimum"],["-x^2-y^2","maximum"],["x*y","saddle"],["x^4+y^4","degenerate"]] as const){
      const r=plan("scalar",[f],axes(2)).evaluate([0,0]);
      assert.equal(r.status,"value",r.reason);assert.equal(r.criticalPoint?.classification,classification);assert.equal(r.criticalPoint?.residual,0);
    }
    const a=axes(2);a[0]={...a[0]!,min:0};
    assert.equal(plan("scalar",["x^2+y^2"],a).evaluate([0,0]).criticalPoint?.classification,"boundary");
  });
  it("classifies vector equilibria only at residual-qualified points; does not claim nonlinear centers",()=>{
    for(const [fs,classification] of [[["x","y"],"source"],[["-x","-y"],"sink"],[["x","-y"],"saddle"],
      [["x-y","x+y"],"spiral-source"],[["-y","x"],"nonhyperbolic"]] as const){
      const p=plan("vector",[...fs],axes(2));
      assert.equal(p.evaluate([0,0]).criticalPoint?.classification,classification);
      assert.equal(p.evaluate([1,0]).criticalPoint?.classification,"not-critical");
    }
    assert.equal(plan("vector",["x","y","z"]).evaluate([0,0,0]).criticalPoint?.classification,"source");
  });
  it("withholds incompatible unit aggregates, but retains component derivatives",()=>{
    const a=axes(2);a[1]={...a[1]!,unit:"s"};
    const r=plan("vector",["x","y"],a,["m/s","s/s"]).evaluate([1,1],{direction:[1,1]});
    assert.equal(r.status,"partial");assert.ok(r.jacobian);assert.equal(r.divergence,null);assert.equal(r.curl,null);
    assert.equal(r.directionalDerivative,null);assert.equal(r.criticalPoint,null);
    const s=plan("scalar",["x^2+y^2"],a).evaluate([1,1]);tuple(s.gradient,[2,2]);assert.equal(s.laplacian,null);
  });
  it("keeps undefined derivatives, open domains and zero directions distinct from valid zero fields",()=>{
    const p=plan("vector",["1/x","y"],axes(2));assert.equal(p.evaluate([0,0]).status,"undefined");
    const q=plan("scalar",["abs(x)+y^2"],axes(2));assert.equal(q.evaluate([0,0]).status,"undefined");
    const a=axes(2);a[0]={...a[0]!,includeMin:false};
    assert.equal(plan("scalar",["x+y"],a).evaluate([-3,0]).status,"invalid");
    const r=plan("vector",["0","0"],axes(2)).evaluate([1,1],{direction:[0,0]});assert.equal(r.status,"partial");tuple(r.value,[0,0]);assert.equal(r.directionalDerivative,null);
  });
  it("samples a 3D slice with explicit invalid masks and aggregate bounds",()=>{
    const p=plan("vector",["1/x","y","z"]);
    const r=sampleMathematicalField(p,[5,5,1],{},[null,null,0]);assert.equal(r.status,"partial");assert.equal(r.points.length,25);
    assert.equal(r.mask.filter(x=>x==="undefined").length,5);assert.ok(r.points.every(v=>v[2]===0));assert.equal(r.samples[12]?.value,null);
    assert.equal(r.conservativeDiagnostic,"inconclusive");
    const b=sampleMathematicalField(p,[5,5,1],{maxEvaluations:2},[null,null,0]);assert.equal(b.status,"limit");assert.equal(b.mask.filter(x=>x==="not-evaluated").length,23);
    const c=sampleMathematicalField(p,[5,5,1],{},[null,null,0],{shouldCancel:()=>true});assert.equal(c.status,"cancelled");assert.ok(c.mask.every(m=>m==="not-evaluated"));
    assert.equal(sampleMathematicalField(p,[33,33,1],{},[null,null,0]).status,"invalid");
    assert.equal(sampleMathematicalField(p,[5,5,1]).status,"invalid");
  });
  it("constructs slice glyphs and zero contours without bridging invalid cells",()=>{
    const grid=sampleMathematicalField(plan("scalar",["x+y"],axes(2)),[5,5]);
    const preview=buildMathematicalFieldSlicePreview(grid);assert.ok(preview);
    assert.ok(preview.glyphs.length>0);assert.ok(preview.contours.length>0);
    for(const segment of preview.contours)for(const p of segment)near(p[0]+p[1],1);
    const broken=sampleMathematicalField(plan("scalar",["y/x"],axes(2)),[5,5]);
    const masked=buildMathematicalFieldSlicePreview(broken);assert.ok(masked);
    assert.ok(masked.contours.every(segment=>segment.every(p=>p[0]!==0.5)));
    const slice=buildMathematicalFieldSlicePreview(sampleMathematicalField(plan("vector",["x","y","z"]),[5,1,5],{},[null,0,null]));
    assert.ok(slice);tuple(slice.axes,[0,2]);assert.equal(slice.cells.length,25);
  });
  it("reports pointwise curl evidence in sampled fields without certifying global conservativity",()=>{
    const p=sampleMathematicalField(plan("vector",["-y","x"],axes(2)),[5,5]);
    assert.equal(p.status,"completed");assert.equal(p.conservativeDiagnostic,"nonzero-curl-observed");
    const q=sampleMathematicalField(plan("vector",["2*x","2*y"],axes(2)),[5,5]);
    assert.equal(q.conservativeDiagnostic,"all-samples-consistent-with-zero-curl");
  });
});
describe("MK-D04 document integration",()=>{
  const domain={min:-2,max:2,includeMin:true,includeMax:true};
  const expr=(source:string,scope=["x","y","a"])=>{const parsed=parseGraph2DExpression(source,scope);assert.ok(parsed.ok);return {source,variable:"xy" as const,ast:parsed.ast};};
  it("preserves Graph implicit source identity, fixed parameter bindings and log10 dialect",()=>{
    const document=createGraph2DDocument({stableKey:"d04-implicit",source:{objects:[{id:"f",label:"f",kind:"implicit",expression:expr("log(x)+a*y"),domain,yDomain:domain}],variables:[{name:"a",value:2}],assumptions:[]}});
    const before=serializeGraph2DDocument(document),adapter=prepareGraphDocumentField(document,"f");assert.ok(adapter.status==="ready");
    const r=adapter.plan.evaluate([1,0]);assert.equal(r.status,"value",r.reason);tuple(r.gradient,[1/Math.LN10,2]);assert.equal(r.source?.objectId,"f");
    assert.equal(r.source?.structuralHash,document.identity.structuralHash);assert.equal(serializeGraph2DDocument(document),before);
  });
  it("uses committed Graph planar vector formulas and field units",()=>{
    const document=createGraph2DDocument({stableKey:"d04-vector",source:{objects:[{id:"f",label:"Rotation",kind:"phase-portrait",
      xDerivative:expr("-y",["x","y"]),yDerivative:expr("x",["x","y"]),domain,yDomain:domain,timeSpan:2,seeds:[],fieldUnits:{x:"m",y:"m",time:"s"}}],variables:[],assumptions:[]}});
    const before=serializeGraph2DDocument(document),adapter=prepareGraphDocumentField(document,"f");assert.ok(adapter.status==="ready");
    const r=adapter.plan.evaluate([1,0]);assert.equal(r.curl,2);assert.equal(r.componentUnits[0],"m/s");assert.equal(serializeGraph2DDocument(document),before);
  });
  it("preserves the Vector Field Explorer expression document and actual unit convention",()=>{
    const document=createVectorField3DDocument({axes:[{role:"x",label:"X",unit:"m",min:-2,max:2},{role:"y",label:"Y",unit:"m",min:-2,max:2},{role:"z",label:"Z",unit:"m",min:-2,max:2}],timeUnit:"s",
      field:{kind:"expressions",components:[vectorField3DExpression("-y","m/s"),vectorField3DExpression("x","m/s"),vectorField3DExpression("0","m/s")]},seeds:[],
      display:{density:[4,4,4],maxGlyphs:64,magnitudeScale:1,colorBy:"speed"},solver:{absoluteTolerance:1e-6,relativeTolerance:1e-6,maxSteps:100,maxTime:5}},{stableKey:"d04-spatial"});
    const before=serializeVectorField3DDocument(document),adapter=prepareVectorField3DDocumentField(document);assert.ok(adapter.status==="ready");
    const r=adapter.plan.evaluate([1,0,0]);tuple(r.curl as readonly number[],[0,0,2]);assert.equal(r.source?.id,document.identity.id);assert.equal(serializeVectorField3DDocument(document),before);
    const unsupported=prepareVectorField3DDocumentField({...document,source:{...document.source,field:{kind:"scientific-bundle"} as never}});assert.equal(unsupported.status,"unsupported");
  });
});
