import { describe, expect, it } from "vitest";
import { insertSplineKnot, type SplineCurve } from "@math3d/core";
import { adaptCurveDefinition } from "./infrastructure";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace, serializeCurveAnalysisWorkspace } from "./persistence";
import { curveFromSceneDefinition, editSceneCurve } from "./curveScene";
import { curveDependencyCacheKey, curveWorkerInputFingerprint, executeCurveWorkerRequest, type CurveComputationArtifact, type CurveWorkerRequest } from "./curveComputation";
import { fittedSplineCreationInfo, retainWorkerFittedSpline } from "./splineFitScene";
import { exportCurveSource, fitCurvePoints, importCurveSource } from "./curveFitExchange";
import { executeCurveNumericalStudy } from "./curveNumericalStudy";
import { fitRecheckMatches } from "./curveFitRecheck";

async function fixture(controls=3,degree=2,tolerance=1e-10,count=31){
  const definition=adaptCurveDefinition({id:"source",revision:2,label:"Parabola",representation:"parametric",dimension:2,expressions:{x:"t",y:"t*t"},
    domain:{parameter:"t",min:-2,max:3,closed:false,periodic:false},units:{position:"cm",parameter:"s",angle:"rad"}});
  const ts=Array.from({length:count},(_,i)=>-2+5*i/(count-1));
  const request:CurveWorkerRequest={requestId:"fit",operation:"spline-fit",curveId:"source",curveRevision:2,curveFingerprint:definition.fingerprint,dependencies:[],backendVersion:"curve-worker-v3",
    positions:Float64Array.from(ts.flatMap(t=>[t,t*t,0])),parameterValues:Float64Array.from(ts),tolerance,targetCount:count,workload:"10k",parameters:{dimension:2,degree,controlPoints:controls},consumers:["derived"]};
  request.inputFingerprint=curveWorkerInputFingerprint(request.positions,request.parameterValues);
  const result=await executeCurveWorkerRequest(request,()=>{},()=>false);
  const artifact:CurveComputationArtifact={...result,artifactId:"fit-artifact",cacheKey:curveDependencyCacheKey(request),operation:"spline-fit",curveId:"source",curveRevision:2,state:"ready",consumers:request.consumers,createdAt:1};
  return{definition,request,artifact};
}
describe("editable worker fits in project Curve scenes",()=>{
  it("preserves source identity, original observations and scaled parameter units through edits and reopening",async()=>{
    const f=await fixture(),workspace=createCurveAnalysisWorkspaceDocument();
    const next=retainWorkerFittedSpline(workspace,f.artifact,f.request,f.definition),entry=next.scene.entries[0];
    expect(workspace.scene.entries).toHaveLength(0);expect(entry.id).not.toBe(f.definition.identity.curveId);
    expect(entry.definition.units).toEqual(f.definition.units);expect(entry.definition.domain.min).toBe(-2);expect(entry.definition.domain.max).toBe(3);
    const p=curveFromSceneDefinition(entry.definition).eval(2);expect(p.x).toBeCloseTo(2);expect(p.y).toBeCloseTo(4);
    const raw=entry.definition.source.settings!.fitStudy as string,study=JSON.parse(raw);
    expect(study.points).toHaveLength(31);expect(study.source.curveId).toBe("source");expect(study.source.revision).toBe(2);
    expect(fittedSplineCreationInfo(entry.definition)).toMatchObject({changed:false,accepted:true});
    const controls=entry.definition.source.controlPoints!.map(p=>[...p]);controls[1][1]+=1;
    const edited={...next,scene:editSceneCurve(next.scene,entry.id,{definition:{...entry.definition,source:{...entry.definition.source,controlPoints:controls}}})};
    const reopened=parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(edited));
    expect(reopened.scene.entries[0].definition.identity.curveRevision).toBe(2);
    expect(reopened.scene.entries[0].definition.source.settings!.fitStudy).toBe(raw);
    expect(importCurveSource(exportCurveSource(reopened.scene.entries[0].definition))).toEqual(reopened.scene.entries[0].definition);
    expect(fittedSplineCreationInfo(reopened.scene.entries[0].definition)).toMatchObject({changed:true,accepted:true,maximum:study.maximum});
    expect(reopened.sceneEvidence[0].kind).toBe("fit");expect(reopened.sceneEvidence[0].sources[0].revision).toBe(1);
  });
  it("keeps unmet tolerance explicit while allowing an independent editable candidate",async()=>{
    const f=await fixture(2,1,1e-12),next=retainWorkerFittedSpline(createCurveAnalysisWorkspaceDocument(),f.artifact,f.request,f.definition);
    expect(fittedSplineCreationInfo(next.scene.entries[0].definition)).toMatchObject({accepted:false,changed:false});
    expect(next.scene.entries[0].definition.warnings.join(" ")).toContain("did not meet");
  });

  it("rechecks the edited parabola at its original parameters and preserves shape under knot insertion",async()=>{
    const f=await fixture();
    const original=retainWorkerFittedSpline(createCurveAnalysisWorkspaceDocument(),f.artifact,f.request,f.definition);
    const entry=original.scene.entries[0];
    const controls=entry.definition.source.controlPoints!.map(point=>[...point]);
    controls[1][1]+=1;
    const editedScene=editSceneCurve(original.scene,entry.id,{definition:{...entry.definition,source:{...entry.definition.source,controlPoints:controls}}});
    const edited=editedScene.entries[0].definition;
    const recheck=executeCurveNumericalStudy({kind:"fit-recheck",definition:edited}).evidence;
    const expectedRms=Math.hypot(...Array.from({length:31},(_,index)=>2*(index/30)*(1-index/30)))/Math.sqrt(31);
    expect(recheck.summary).toMatchObject({"Current fit meets tolerance":false,"Worst observation":16,"Worst parameter":.5,"Observations measured":31});
    expect(recheck.summary["Current maximum residual"]).toBeCloseTo(.5,9);
    expect(recheck.summary["Current RMS residual"]).toBeCloseTo(expectedRms,9);
    expect(recheck.summary["Maximum residual at creation"]).toBe(JSON.parse(entry.definition.source.settings!.fitStudy as string).maximum);
    expect(recheck.settings).toMatchObject({operation:"fit-recheck",creationArtifactId:f.artifact.artifactId});
    expect(fitRecheckMatches(recheck,entry.definition)).toBe(false);
    expect(fitRecheckMatches(recheck,edited)).toBe(true);

    const withKnot=insertSplineKnot((curveFromSceneDefinition(edited) as SplineCurve).spline,.5);
    const inserted=editSceneCurve(editedScene,entry.id,{definition:{...edited,source:{...edited.source,knots:withKnot.knotVector,
      weights:withKnot.weights,controlPoints:withKnot.controlPoints.map(point=>[point.x,point.y])}}}).entries[0].definition;
    const insertedRecheck=executeCurveNumericalStudy({kind:"fit-recheck",definition:inserted}).evidence;
    expect(insertedRecheck.summary["Current maximum residual"]).toBeCloseTo(.5,9);
    expect(insertedRecheck.summary["Current RMS residual"]).toBeCloseTo(expectedRms,9);
    expect(fitRecheckMatches(recheck,inserted)).toBe(false);

    const reopened=parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace({...original,scene:editedScene,sceneEvidence:[...original.sceneEvidence,recheck]}));
    expect(reopened.sceneEvidence).toEqual([...original.sceneEvidence,recheck]);
    expect(reopened.scene.entries[0].definition.source.settings?.fitStudy).toBe(entry.definition.source.settings?.fitStudy);
    expect(fitRecheckMatches(reopened.sceneEvidence[1],reopened.scene.entries[0].definition)).toBe(true);
  });

  it("rechecks imported point fits and rejects incompatible or incomplete archived observations",()=>{
    const fit=fitCurvePoints([{x:0,y:0,z:0},{x:1,y:2,z:0}],{dimension:2,degree:1,controls:2,tolerance:1e-8,
      parameterization:"chord",ridge:0,units:" m "});
    const definition=fit.definition;
    const run=(source=definition)=>executeCurveNumericalStudy({kind:"fit-recheck",definition:source});
    expect(run().evidence.summary).toMatchObject({"Current fit meets tolerance":true,"Observations measured":2});
    expect(()=>run({...definition,units:{...definition.units,position:"cm"}})).toThrow(/units must match/);
    expect(()=>run({...definition,units:{...definition.units,parameter:"seconds"}})).toThrow(/units must match/);
    expect(()=>run({...definition,domain:{...definition.domain,min:1,max:2},
      source:{...definition.source,knots:definition.source.knots!.map(knot=>knot+1)}})).toThrow(/parameter domain must match/);
    const archive=JSON.parse(definition.source.settings!.fitStudy as string);
    const withArchive=(next:object)=>({...definition,source:{...definition.source,
      settings:{...definition.source.settings,fitStudy:JSON.stringify({...archive,...next})}}});
    expect(()=>run(withArchive({points:[]}))).toThrow(/observations with matching recorded parameters/);
    expect(()=>run(withArchive({parameters:[0,2]}))).toThrow(/outside the spline domain/);
    expect(()=>run(withArchive({points:[{x:null,y:0},{x:1,y:2}]}))).toThrow(/missing finite coordinates/);
  });
  it("rejects stale, mismatched and malformed results without changing the workspace",async()=>{
    const f=await fixture(),workspace=createCurveAnalysisWorkspaceDocument();
    expect(()=>retainWorkerFittedSpline(workspace,f.artifact,f.request,{...f.definition,fingerprint:"changed"})).toThrow(/no longer matches/);
    expect(()=>retainWorkerFittedSpline(workspace,{...f.artifact,cacheKey:"wrong"},f.request,f.definition)).toThrow(/no longer matches/);
    expect(()=>retainWorkerFittedSpline(workspace,{...f.artifact,state:"failed"},f.request,f.definition)).toThrow(/no longer matches/);
    const changed=f.request.positions.slice();changed[0]+=1;
    expect(()=>retainWorkerFittedSpline(workspace,f.artifact,{...f.request,positions:changed},f.definition)).toThrow(/no longer matches/);
    expect(()=>retainWorkerFittedSpline(workspace,{...f.artifact,statistics:{...f.artifact.statistics,requestedTolerance:1}},f.request,f.definition)).toThrow(/settings/);
    expect(()=>retainWorkerFittedSpline(workspace,{...f.artifact,output:f.artifact.output.slice(1)},f.request,f.definition)).toThrow(/artifact/);
    expect(workspace.scene.entries).toHaveLength(0);expect(workspace.sceneEvidence).toHaveLength(0);
    expect(retainWorkerFittedSpline(workspace,{...f.artifact,state:"cached"},f.request,f.definition).scene.entries).toHaveLength(1);
  });
  it("bounds interactive handle editing and retains the large-fit download path",async()=>{
    const f=await fixture(257,1,1,300);
    expect(()=>retainWorkerFittedSpline(createCurveAnalysisWorkspaceDocument(),f.artifact,f.request,f.definition)).toThrow(/256 controls/);
  });
});
