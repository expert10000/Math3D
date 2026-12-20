import { analyzeGraph2DPolarMeasurement, createGraph2DDocument, evaluateGraph2DExpression, parseGraph2DExpression } from "@math3d/core";
import { expect, it } from "vitest";
import { curveAtlasRegistry } from "../../../packages/core/src/atlas/atlasRegistry";
import { createCurveAtlasPreset } from "../../../packages/core/src/atlas/atlasDocuments";
import { promoteGraph2DToCurve } from "../../../packages/core/src/graph2dInterop";
import { parseCurveDocument, serializeCurveDocument } from "../../../packages/core/src/curveDocument";
import { prepareCurveDocumentDifferential } from "../../../packages/core/src/mathematicalParametricDocuments";
import { prepareNativeCurve, runGraphCommand } from "../../../packages/core/src/nativeGraphCommands";
import { curvature2D } from "../../../packages/core/src/geometry/curve-core/eval/curvature";
import { secondDerivative } from "../../../packages/core/src/geometry/curve-core/eval/secondDerivative";
import { torsion } from "../../../packages/core/src/geometry/curve-core/eval/torsion";
import { closestPointOnCurve, createDerivedCurveCollection } from "../../../packages/core/src/geometry/curve-core/derived/derivedOperations";
import { sampleCurveRobust } from "../../../packages/core/src/geometry/curve-core/sampling/sampleRobust";
import { evaluateCurve } from "../../../packages/core/src/geometry/curve-core/eval/evaluateCurve";
import { arcLength } from "../../../packages/core/src/geometry/curve-core/eval/arcLength";
import { createCurveDocument } from "../../../packages/core/src/curveDocument";
import { sampleMathematicalParametricRegularity } from "../../../packages/core/src/mathematicalParametricDifferential";
import { derivative } from "../../../packages/core/src/geometry/curve-core/eval/derivative";
import { thirdDerivative } from "../../../packages/core/src/geometry/curve-core/eval/thirdDerivative";
import { frenetFrame } from "../../../packages/core/src/geometry/curve-core/eval/frenetFrame";
import { analyzeCurveDifferentialGeometry } from "../../../packages/core/src/geometry/curve-core/analysis/differentialGeometry";

function atlasRows() {
  const rows: string[] = [];
  let promoted = 0, ready = 0, changed = 0;
  const interval = (d: { min:number; max:number; includeMin:boolean; includeMax:boolean }) =>
    (d.includeMin ? "[" : "(") + d.min + "," + d.max + (d.includeMax ? "]" : ")");
  for (const entry of curveAtlasRegistry.entries) {
    const graph = createCurveAtlasPreset(entry.id).template;
    for (const object of graph.source.objects) {
      if (!("domain" in object)) throw Error(entry.id);
      const source = interval(object.domain);
      const key = [entry.id, object.id, object.kind, source].join(" ");
      if (object.kind !== "parametric" && object.kind !== "explicit-cartesian" && object.kind !== "polar") {
        expect(() => promoteGraph2DToCurve(graph, object.id)).toThrow(/Select an explicit/);
        rows.push(key + " promotion unsupported");
        continue;
      }
      const curve = promoteGraph2DToCurve(graph, object.id).document;
      promoted++;
      const result = prepareCurveDocumentDifferential(parseCurveDocument(serializeCurveDocument(curve)));
      if (result.status !== "ready") {
        rows.push(key + " " + result.status + " " + result.reason);
        continue;
      }
      if (object.kind === "explicit-cartesian") {
        for(const f of [.27181,.71828]){
          const x=object.domain.min+f*(object.domain.max-object.domain.min);
          const value=evaluateGraph2DExpression(object.expression.ast,{x,...Object.fromEntries(graph.source.variables.map(v=>[v.name,v.value]))});
          const resultAtX=result.plan.evaluate([x],{method:"automatic"});
          if(value.ok)expect(resultAtX.position?.[1],key).toBeCloseTo(value.value,7);
          else expect(resultAtX.position,key).toBeNull();
        }
      }
      if(object.kind==="polar"){
        expect(curve.source.definition.expressions?.r).toBe(object.rExpression.source);
        expect(result.plan.axes[0]?.id).toBe("theta");
        for(const f of [0,.357,1]){
          const theta=f===1?object.domain.max:object.domain.min+f*(object.domain.max-object.domain.min);
          if((!f&&!object.domain.includeMin)||(f===1&&!object.domain.includeMax))continue;
          const radius=evaluateGraph2DExpression(object.rExpression.ast,{theta,...Object.fromEntries(graph.source.variables.map(v=>[v.name,v.value]))});
          const at=result.plan.evaluate([theta],{method:"automatic"});
          if(radius.ok){
            expect(at.position?.[0],key).toBeCloseTo(radius.value*Math.cos(theta),6);
            expect(at.position?.[1],key).toBeCloseTo(radius.value*Math.sin(theta),6);
          }else expect(at.position,key).toBeNull();
        }
      }
      ready++;
      const target = interval(result.plan.axes[0]!);
      if (target !== source) changed++;
      rows.push(key + " ready " + target);
    }
  }
  return { rows: rows.sort(), promoted, ready, changed };
}
const audit = atlasRows();
it("GC-01 tracks each authored Atlas branch and differential adapter after reopening", () => {
  expect([curveAtlasRegistry.entries.length, audit.rows.length, audit.promoted, audit.ready]).toEqual([149,169,154,154]);
  expect(audit.rows).toMatchSnapshot();
});
it("GC-02 preserves all endpoint flags", () => expect(audit.changed).toBe(0));

const domain = {tMin:0,tMax:1};
const base = {id:"test",name:"test",kind:"custom" as const,domain};
const parabola = {...base,dimension:2 as const,eval:(t:number)=>({x:t,y:t*t})};
it("GC-03 recovers the endpoint second derivative vector", () => {
  expect(secondDerivative(parabola,0).x).toBeCloseTo(0,5);
});
it("GC-04 withholds ordinary curvature at a stationary cusp", () => {
  const cusp = {...parabola,domain:{tMin:-1,tMax:1},eval:(t:number)=>({x:t*t,y:t**3}),
    derivative:(t:number)=>({x:2*t,y:3*t*t}),secondDerivative:(t:number)=>({x:2,y:6*t})};
  expect(curvature2D(cusp,0)).toBeNull();
});
it("GC-04 distinguishes a line from a planar curve with defined torsion", () => {
  const line = {...base,dimension:3 as const,eval:(t:number)=>({x:t,y:0,z:0}),
    derivative:()=>({x:1,y:0,z:0}),secondDerivative:()=>({x:0,y:0,z:0})};
  expect(torsion(line,.5)).toBeNull();
});
function plot(formula:string) {
  const layer = runGraphCommand("Plot["+formula+",{x,0,1}]").layers[0]!;
  if (!("expressions" in layer)) throw Error("Expected curve");
  return prepareNativeCurve(layer);
}
it("GC-05 displays oscillations missed by a uniform grid", () => {
  const p = plot("Cos[320 Pi x]");
  expect(p.probe(1/320).point?.[1]).toBeCloseTo(-1);
  expect(Math.min(...p.sample().segments.flat().map(point=>point[1]))).toBeLessThan(-.99);
});


it("GC-02 respects all four endpoint combinations in point and grid requests", () => {
  for (const includeMin of [true,false]) for (const includeMax of [true,false]) {
    const doc = createCurveDocument({source:{representation:"parametric",dimension:2,
      domain:{parameter:"t",min:0,max:1,closed:false,periodic:false},
      units:{position:"m",parameter:"1",angle:"rad"},orientation:{},derivatives:{},
      definition:{familyId:"test",expressions:{x:"cos(t)",y:"sin(t)"},settings:{includeMin,includeMax}},dependencies:[]}});
    const result = prepareCurveDocumentDifferential(parseCurveDocument(serializeCurveDocument(doc)));
    if (result.status !== "ready") throw Error(result.reason);
    const settings = {method:"automatic" as const};
    expect(result.plan.evaluate([0],settings).status).toBe(includeMin ? "value" : "invalid");
    expect(result.plan.evaluate([1],settings).status).toBe(includeMax ? "value" : "invalid");
    expect(result.plan.evaluate([.5],settings).status).toBe("value");
    const grid = sampleMathematicalParametricRegularity(result.plan,[5],settings);
    expect(grid.statuses).toEqual(Array(5).fill("value"));
  }
});
it("GC-02 does not evaluate an excluded endpoint on a reversed arc", () => {
  const calls:number[] = [];
  const curve = {...parabola,domain:{...domain,includeMin:false,includeMax:true},
    eval:(t:number)=>{calls.push(t);return parabola.eval(t);}};
  const reverse = (c:typeof curve | ReturnType<typeof createDerivedCurveCollection>["branches"][number]) =>
    createDerivedCurveCollection({id:"reverse",operation:"reverse",sources:[{curve:c,curveId:c.id,revision:1}]}).branches[0]!;
  const reversed = reverse(curve);
  expect(reversed.domain.includeMax).toBe(false);
  expect(reverse(reversed).domain).toMatchObject(curve.domain);
  expect(()=>evaluateCurve(curve,0)).toThrow(/outside/);
  expect(()=>arcLength(curve)).toThrow(/included/);
  sampleCurveRobust(reversed);
  expect(closestPointOnCurve(curve,{x:0,y:0}).parameter).toBeGreaterThan(0);
  const split = createDerivedCurveCollection({id:"split",operation:"split",sources:[{curve,curveId:curve.id,revision:1}]});
  expect(split.branches[0]!.domain).toMatchObject({includeMin:false,includeMax:true});
  expect(split.branches[1]!.domain).toMatchObject({includeMin:true,includeMax:true});
  expect(calls.length).toBeGreaterThan(1);
  expect(calls).not.toContain(0);
});

it("GC-03 differentiates at both ends, just inside, and in the interior", () => {
  const cubic = {...base,dimension:3 as const,eval:(t:number)=>({x:t,y:t*t,z:t**3})};
  for (const t of [0,1e-8,.5,1-1e-8,1]) {
    const d = derivative(parabola,t), dd = secondDerivative(parabola,t), ddd = thirdDerivative(cubic,t);
    expect(d.x).toBeCloseTo(1,8);
    expect(d.y).toBeCloseTo(2*t,8);
    expect(dd.x).toBeCloseTo(0,5);
    expect(dd.y).toBeCloseTo(2,5);
    expect(ddd.x).toBeCloseTo(0,3);
    expect(ddd.y).toBeCloseTo(0,3);
    expect(ddd.z).toBeCloseTo(6,3);
  }
  expect(secondDerivative({...parabola,domain:{tMin:20,tMax:120}},120).y).toBeCloseTo(2,5);
  expect(()=>secondDerivative({...parabola,domain:{tMin:1,tMax:1+Number.EPSILON}},1)).toThrow(/distinct/);
  const analytic = {...cubic,eval:()=>{throw Error("unexpected sample");},thirdDerivative:()=>({x:0,y:0,z:6})};
  expect(thirdDerivative(analytic,1).z).toBe(6);
});

it("GC-04 distinguishes stationary parametrization, regular line and planar circle across APIs", () => {
  const line = {...base,dimension:3 as const,eval:(t:number)=>({x:t,y:0,z:0}),
    derivative:()=>({x:1,y:0,z:0}),secondDerivative:()=>({x:0,y:0,z:0}),thirdDerivative:()=>({x:0,y:0,z:0})};
  const stationary = {...line,eval:(t:number)=>({x:t**3,y:0,z:0}),derivative:(t:number)=>({x:3*t*t,y:0,z:0}),
    secondDerivative:(t:number)=>({x:6*t,y:0,z:0}),thirdDerivative:()=>({x:6,y:0,z:0})};
  const circle = {...line,eval:(t:number)=>({x:Math.cos(t),y:Math.sin(t),z:0}),
    derivative:(t:number)=>({x:-Math.sin(t),y:Math.cos(t),z:0}),
    secondDerivative:(t:number)=>({x:-Math.cos(t),y:-Math.sin(t),z:0}),
    thirdDerivative:(t:number)=>({x:Math.sin(t),y:-Math.cos(t),z:0})};
  for (const [curve,k,tau] of [[line,0,null],[stationary,null,null],[circle,1,0]] as const) {
    const frame = frenetFrame(curve,0);
    expect(frame).toMatchObject({curvature:k,torsion:tau,defined:tau!==null});
    const study = analyzeCurveDifferentialGeometry(curve,{parameters:[0,.5,1]});
    expect(study.points[0]).toMatchObject({curvature:k,torsion:tau});
    if (curve===line) expect(study.statistics.torsion).toBeNull();
  }
});
it("GC-05 catches midpoint aliases and separates limits from poles", () => {
  for (const frequency of [320,640]) {
    const p = plot("Cos["+frequency+" Pi x]");
    const sample = p.sample();
    const points = sample.segments.flat();
    expect(sample.unresolved).toHaveLength(0);
    expect(sample.segments.length).toBe(1);
    expect(Math.max(...points.map(v=>v[1]))).toBeGreaterThan(.99);
    expect(Math.min(...points.map(v=>v[1]))).toBeLessThan(-.99);
    expect(points.every((v,i)=>!i||v[0]>points[i-1]![0])).toBe(true);
    const limited = p.sample(160,10);
    expect(limited.evaluations).toBe(10);
    expect(limited.unresolved.length).toBeGreaterThan(0);
    expect(limited.breaks).toBe(0);
  }
  expect(plot("2").sample().evaluations).toBeLessThan(500);
  expect(plot("1/(x-.3)").sample().segments.every(s=>s.every(p=>p[0]<.3)||s.every(p=>p[0]>.3))).toBe(true);
  const control = new AbortController();
  control.abort();
  expect(()=>plot("x").sample(160,500,control.signal)).toThrow(/cancelled/);
});

it("GC-07 separates defined values from undefined derivatives and keeps Graph scope",()=>{
  function probe(source:string,x:number) {
    const parsed=parseGraph2DExpression(source,["x","a"]);
    if(!parsed.ok)throw Error(parsed.diagnostics[0]?.message);
    const graph=createGraph2DDocument({stableKey:"scope",source:{variables:[{name:"a",value:2}],assumptions:[],
      objects:[{kind:"explicit-cartesian",id:"f",label:"f",domain:{min:-2,max:2,includeMin:true,includeMax:true},
        expression:{source,variable:"x",ast:parsed.ast}}]}});
    const result=prepareCurveDocumentDifferential(promoteGraph2DToCurve(graph,"f").document);
    if(result.status!=="ready")throw Error(result.reason);
    return result.plan.evaluate([x],{method:"automatic"});
  }
  expect(probe("ln(x)+a*log(10)",1).position).toEqual([1,2]);
  expect(probe("ln(x)",-1).position).toBeNull();
  for(const x of [0,1e-10]){
    const r=probe("sinc(x)",x);
    expect(r.position?.[1]).toBe(1);
    expect(r.hessians?.[1]?.[0]?.[0]).toBeCloseTo(-1/3,10);
  }
  for(const f of ["asinh(sinh(x))","acosh(cosh(x))"])expect(probe(f,1).jacobian?.[1]?.[0]).toBeCloseTo(1,10);
  expect(probe("acosh(x)",1)).toMatchObject({position:[1,0],jacobian:null});
  expect(probe("sign(x)",0)).toMatchObject({position:[0,0],jacobian:null});
  for(const x of [-1,1])expect(probe("sign(x)",x).position).toEqual([x,x]);
});

it("GC-08 preserves negative radii, speed through the origin and separate visits",()=>{
  function polar(source:string){
    const parsed=parseGraph2DExpression(source,["theta"]);
    if(!parsed.ok)throw Error(parsed.diagnostics[0]?.message);
    const domain={min:0,max:4*Math.PI,includeMin:true,includeMax:true};
    const document=createGraph2DDocument({stableKey:"polar",source:{variables:[],assumptions:[],
      objects:[{kind:"polar",id:"r",label:"r",domain,rExpression:{source,variable:"theta",ast:parsed.ast}}]}});
    const result=prepareCurveDocumentDifferential(parseCurveDocument(serializeCurveDocument(promoteGraph2DToCurve(document,"r").document)));
    if(result.status!=="ready")throw Error(result.reason);
    return {at:(t:number)=>result.plan.evaluate([t],{method:"automatic"}),document,domain};
  }
  expect(polar("cos(theta)").at(Math.PI).position?.[0]).toBeCloseTo(1);
  expect(polar("cos(theta)").at(Math.PI/2).regularity).toBe("regular");
  expect(polar("1+cos(theta)").at(Math.PI).regularity).toBe("degenerate");
  const {document,domain,at}=polar("1");
  const reference=analyzeGraph2DPolarMeasurement({document,objectId:"r",kind:"arc-length",interval:domain});
  expect(reference.value).toBeCloseTo(4*Math.PI,8);
  expect(at(3*Math.PI).parameters[0]).toBe(3*Math.PI);
  expect(at(3*Math.PI).minimumStretch!*domain.max).toBeCloseTo(reference.value!,8);
});
