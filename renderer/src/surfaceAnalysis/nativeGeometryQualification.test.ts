import {describe,it} from "vitest";
import assert from "node:assert/strict";
import {createAtlasReference,createAtlasSurfaceDocument,updateAtlasSurfaceDocument,parseSurfaceDocument,serializeSurfaceDocument} from "@math3d/core";
import {runNativeGeometryStudy} from "./nativeGeometryStudy";
import {qualifyNativeGeometryStudy,nativeGeometryQualificationJson,benchmarkNativeGeometryStudy} from "./nativeGeometryQualification";

describe("MK-D10 source-bound scientific qualification",()=>{
  // Each fixture independently runs the full 9/17/33 computation, qualification and cold source replay.
  for(const id of ["plane","cylinder","torus"] as const)it(`qualifies native ${id} with independent references, replay and common UV evidence`,()=>{
      const source=createAtlasSurfaceDocument(createAtlasReference(id));
      const study=runNativeGeometryStudy(source),q=qualifyNativeGeometryStudy(study,source);
      assert.equal(q.report.status,"qualified",JSON.stringify(q.report.checks));
      assert.equal(q.report.replayedStudyHash,study.reportHash);assert.equal(q.report.analytical.length,3);
      assert.ok(q.report.analytical.every(a=>a.expected===a.compared&&a.maxScaledK!<1e-8&&a.maxScaledH!<1e-8));
      assert.equal(q.report.topology.length,3);assert.ok(q.report.refinement.every(r=>r.samples===49&&r.rmse.length===3));
      const reopened=parseSurfaceDocument(serializeSurfaceDocument(source)),replay=runNativeGeometryStudy(reopened);
      assert.equal(nativeGeometryQualificationJson(qualifyNativeGeometryStudy(replay,reopened)),nativeGeometryQualificationJson(q));
      if(id==="torus"){assert.equal(q.report.smoothIntegral?.status,"completed");assert.ok(Math.abs(q.report.smoothIntegral!.levels.at(-1)!.gaussBonnetResidual)<1e-10);}
  },20000);
  it("rejects stale inputs, mutated vertex mapping, and interrupted replays; never claims partial studies as qualified",()=>{
    const source=createAtlasSurfaceDocument(createAtlasReference("torus")),study=runNativeGeometryStudy(source,{levels:[9]});
    const updated=updateAtlasSurfaceDocument(source,createAtlasReference("torus",{R:4,r:1}));
    assert.equal(qualifyNativeGeometryStudy(study,updated).report.status,"invalid");
    assert.equal(qualifyNativeGeometryStudy(study,source,{shouldCancel:()=>true}).report.status,"cancelled");
    assert.equal(qualifyNativeGeometryStudy(study,source,{deadlineMs:0}).report.status,"limit");
    assert.equal(qualifyNativeGeometryStudy({...study,reportHash:"forged"},source).report.status,"invalid");
    const broken={...study,artifacts:study.artifacts.map(a=>({...a,mesh:{...a.mesh,vertexToCell:[99,...a.mesh.vertexToCell.slice(1)]}}))};
    assert.equal(qualifyNativeGeometryStudy(broken,source).report.status,"failed");
    const partial=runNativeGeometryStudy(source,{levels:[9],maxEvaluations:1});
    assert.notEqual(qualifyNativeGeometryStudy(partial,source).report.status,"qualified");
  });
  it("separates bounded runtime observations from deterministic evidence",()=>{
    const source=createAtlasSurfaceDocument(createAtlasReference("plane"));
    const b=benchmarkNativeGeometryStudy(source,{levels:[9]},2);
    assert.ok(b.reproduced);assert.equal(b.samples.length,2);assert.ok(b.medianMs!>=0);
    assert.equal(b.samples[0]!.studyHash,b.samples[1]!.studyHash);
    assert.throws(()=>benchmarkNativeGeometryStudy(source,{},4));
  });
});
