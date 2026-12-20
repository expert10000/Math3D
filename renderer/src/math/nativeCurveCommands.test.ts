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
