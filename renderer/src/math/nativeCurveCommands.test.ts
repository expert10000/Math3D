import {it,expect} from "vitest";
import {runLanguageCommand,planLanguage,planCommand,lowerLanguage,prepareCurveDocumentDifferential,
  parseCurveDocument,serializeCurveDocument,surfaceExamples} from "@math3d/core";
import {curveEditorSeed,curveSourceFromEditor} from "../projects/nativeProjectRestore";
import {CurveDocumentAdapter} from "../curveAnalysis/curveDocumentAdapter";

const helix="ParametricPlot3D[{Cos[u],Sin[u],u},{u,0,2 Pi}]";
it("GC-10 keeps the 3D helix through editor, pitch change, undo and reopen",()=>{
  expect(planCommand({head:"ParametricPlot3D",arity:2}).handler).toBe("curve");
  expect(lowerLanguage(helix)[0]).toMatchObject({kind:"held"});
  const result=runLanguageCommand(helix);
  if(!result||typeof result!=="object"||!("kind" in result)||result.kind!=="SpaceCurve")throw Error("missing space curve");
  const {document}=result;
  const r=prepareCurveDocumentDifferential(document);
  if(r.status!=="ready")throw Error(r.reason);
  const p=r.plan.evaluate([Math.PI/2],{method:"automatic"}).position!;
  expect(p[0]).toBeCloseTo(0);expect(p.slice(1)).toEqual([1,Math.PI/2]);
  const adapter=new CurveDocumentAdapter(document);
  const seed=curveEditorSeed(document);
  adapter.commitSource(curveSourceFromEditor(document.source,{...seed,z:"2*t"},{tMin:seed.min,tMax:seed.max}));
  expect(curveEditorSeed(adapter.document()).z).toBe("2*t");
  expect(parseCurveDocument(serializeCurveDocument(adapter.undo())).source).toEqual(document.source);
  expect(runLanguageCommand(surfaceExamples[0])).toMatchObject({kind:"Graphics3D",document:{format:"math3d.surface-document"}});
});
it("GC-10 locates invalid coordinates, iterators and options",()=>{
  for(const [s,bad] of [[helix.replace(",u}", "}"),"{Cos[u],Sin[u]}"],[helix.replace("2 Pi","-1"),"{u,0,-1}"],
    [helix.slice(0,-1)+",{u,0,1}]","{u,0,1}"],[helix.slice(0,-1)+",Fake->1]","Fake->1"]]){
    const p=planLanguage(s);
    expect(p.diagnostics.some(d=>s.slice(d.span.start,d.span.end)===bad),s).toBe(true);
    expect(()=>runLanguageCommand(s)).toThrow();
  }
});

import {applyGraph2DAuthoring,createEmptyGraph2DDocument,evaluateGraph2DExpression,commandRegistry} from "@math3d/core";
it("GC-11 maps registry examples into editable Graph sources with the right level and locals",()=>{
  for(const entry of commandRegistry.filter(e=>e.handler==="region")){
    expect(planLanguage(entry.example).status).toBe("ready");
    expect(lowerLanguage(entry.example)[0]).toMatchObject({kind:"held"});
    const result=runLanguageCommand(entry.example);
    if(!result||typeof result!=="object"||!("kind" in result)||result.kind!=="GraphRegion")throw Error(entry.head);
    const {review}=result;
    const scene=applyGraph2DAuthoring(createEmptyGraph2DDocument(entry.head),review.kind==="polar"?
      {type:"create-polar",draft:review.draft}:{type:"create-implicit",draft:review.draft});
    const o=scene.source.objects[0];
    if(o.kind==="polar")expect(evaluateGraph2DExpression(o.rExpression.ast,{theta:0})).toMatchObject({ok:true,value:2});
    else if(o.kind==="implicit")expect(evaluateGraph2DExpression(o.expression.ast,{x:1,y:0})).toMatchObject({ok:true,value:0});
    else throw Error("Wrong Graph object");
  }
  for(const bad of ["ContourPlot[x<y,{x,0,1},{y,0,1}]","ContourPlot[x==1,{x,0,1},{x,0,1}]","PolarPlot[t,{t,0,1},Foo->1]"]){
    expect(planLanguage(bad).status).not.toBe("ready");
    expect(()=>runLanguageCommand(bad)).toThrow();
  }
});

import {prepareNativeCurveStudy,runSpaceCurve} from "@math3d/core";
it("GC-12 distinguishes exact length, numerical visits and bounded integration",()=>{
  for(const [coordinates,result] of [["Cos[q],Sin[q]","2 Pi"],["Cos[q],Sin[q],q","2 Pi Sqrt[2]"]]){
    for(const bounds of ["0,2 Pi","2 Pi,0"]){
      const command="ArcLength[{"+coordinates+"},{q,"+bounds+"}]";
      expect(runLanguageCommand(command)).toMatchObject({kind:"CurveStudy",exact:true,result});
    }
  }
  expect(runLanguageCommand("M3DTraversalLength[{Cos[t],Sin[t]},{t,4 Pi,0}]")).toMatchObject(
    {exact:false,result:{value:expect.closeTo(4*Math.PI,8),status:"complete",tolerance:1e-8}});
  expect(()=>runLanguageCommand("ArcLength[{t,t^2},{t,0,1}]")).toThrow(/M3DTraversalLength/);
  const study=prepareNativeCurveStudy(runSpaceCurve(helix).document);
  expect(study.distance(0,2*Math.PI,{maxEvaluations:4})).toMatchObject({status:"incomplete",evaluations:4,value:null});
  expect(study.distance(2*Math.PI,0).value).toBeCloseTo(2*Math.PI*Math.SQRT2,8);
});
it("GC-12 checks frame handedness and Frenet equations at nonuniform visits",()=>{
  const study=prepareNativeCurveStudy(runSpaceCurve(helix).document);
  const frame=runLanguageCommand("FrenetSerretSystem[{Cos[q],Sin[q],q},q]");
  expect(frame).toMatchObject({exact:true,result:[["1/2","1/2"],[["-Sin[q]/Sqrt[2]","Cos[q]/Sqrt[2]","1/Sqrt[2]"],
    ["-Cos[q]","-Sin[q]","0"],["Sin[q]/Sqrt[2]","-Cos[q]/Sqrt[2]","1/Sqrt[2]"]]]});
  for(const t of [.27,1.31,3.98,5.75]){
    const h=1e-4,j=study.visit(t),l=study.visit(t-h),r=study.visit(t+h);
    expect(j.cumulative.value).toBeCloseTo(t*Math.SQRT2,8);
    expect(j.speed).toBeCloseTo(Math.SQRT2,9);
    expect(j.curvature).toBeCloseTo(.5,8);expect(j.torsion).toBeCloseTo(.5,7);
    const T=j.tangent!,N=j.normal!,B=j.binormal!;
    for(const v of [T,N,B])expect(Math.hypot(v.x,v.y,v.z)).toBeCloseTo(1,9);
    for(const [a,b,c] of [["x","y","z"],["y","z","x"],["z","x","y"]] as const){
      expect(T[b]*N[c]-T[c]*N[b]).toBeCloseTo(B[a],9);
      expect((r.tangent![a]-l.tangent![a])/(2*h*j.speed)).toBeCloseTo(.5*N[a],7);
      expect((r.normal![a]-l.normal![a])/(2*h*j.speed)).toBeCloseTo(.5*(B[a]-T[a]),7);
      expect((r.binormal![a]-l.binormal![a])/(2*h*j.speed)).toBeCloseTo(-.5*N[a],7);
    }
  }
  const probe=(x:string)=>prepareNativeCurveStudy(runSpaceCurve("ParametricPlot3D[{"+x+",0,0},{t,-1,1}]").document).visit(0);
  expect(probe("t")).toMatchObject({curvature:0,torsion:null,normal:null,binormal:null});
  expect(probe("t^2")).toMatchObject({speed:0,curvature:null,torsion:null,tangent:null,normal:null,binormal:null});
});

it("GC-12 keeps repeated visits and detects a coarse grid aligned to a periodic velocity",()=>{
  const path=runSpaceCurve("ParametricPlot3D[{Sin[16*t],0,0},{t,0,2 Pi}]");
  const result=prepareNativeCurveStudy(path.document).distance(0,2*Math.PI,{maxEvaluations:65537,tolerance:1e-6});
  expect(result.value).toBeCloseTo(64,5);
});

it("keeps the native and guided Frenet definition at a small physical scale", () => {
  const document = runSpaceCurve("ParametricPlot3D[{0.000001*Cos[t],0.000001*Sin[t],0.000001*t},{t,0,2 Pi}]").document;
  const visit = prepareNativeCurveStudy(document).visit(.7);
  expect(visit.binormal).not.toBeNull();
  expect(visit.curvature! * 1e-6).toBeCloseTo(.5, 10);
  expect(visit.torsion! * 1e-6).toBeCloseTo(.5, 7);
});
