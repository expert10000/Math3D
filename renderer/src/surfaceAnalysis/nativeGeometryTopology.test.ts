import {describe,it} from "vitest";
import assert from "node:assert/strict";
import {createAtlasReference,createAtlasSurfaceDocument,updateAtlasSurfaceDocument,parseSurfaceDocument,serializeSurfaceDocument} from "@math3d/core";
import {runNativeGeometryStudy,nativeStudyMeshChecksum} from "./nativeGeometryStudy";
import {analyzeNativeGeometryTopology,nativeTopologyEvidenceHash} from "./nativeGeometryTopology";

describe("MK-D08 source-bound atlas seam analysis",()=>{
  it("keeps open-chart and periodic quotient separate and preserves D07 bytes",()=>{
    for(const [id,b,g] of [["cylinder",2,0],["torus",0,1],["catenoid",2,0]] as const){
      const source=createAtlasSurfaceDocument(createAtlasReference(id)),study=runNativeGeometryStudy(source,{levels:[9]});
      const original=study.report.levels[0]!.meshChecksum;
      const open=analyzeNativeGeometryTopology(study,source,9);
      assert.equal(open.status,"completed",open.reason);assert.equal(open.topology?.eulerCharacteristic,1);
      const closed=analyzeNativeGeometryTopology(study,source,9,"atlas-periodic");
      assert.equal(closed.status,"completed",closed.reason);assert.equal(closed.topology?.eulerCharacteristic,0);
      assert.equal(closed.topology?.components[0]?.boundaryLoops,b);assert.equal(closed.topology?.components[0]?.genus,g);
      assert.ok(Math.abs(closed.topology!.gaussBonnetResidual!)<1e-8);
      assert.ok(closed.identifiedVertices>0);assert.equal(nativeStudyMeshChecksum(study.artifacts[0]!.mesh),original);
      const reopened=parseSurfaceDocument(serializeSurfaceDocument(source));
      assert.equal(nativeTopologyEvidenceHash(closed),nativeTopologyEvidenceHash(analyzeNativeGeometryTopology(runNativeGeometryStudy(reopened,{levels:[9]}),reopened,9,"atlas-periodic")));
    }
  });
  it("withholds unsupported pole identification, stale generations, corrupt mesh bytes and cancelled runs",()=>{
    const source=createAtlasSurfaceDocument(createAtlasReference("torus")),study=runNativeGeometryStudy(source,{levels:[9]});
    const updated=updateAtlasSurfaceDocument(source,createAtlasReference("torus",{R:4,r:1}));
    assert.equal(analyzeNativeGeometryTopology(study,updated,9,"atlas-periodic").status,"invalid");
    assert.equal(analyzeNativeGeometryTopology(study,source,9,"atlas-periodic",{shouldCancel:()=>true}).status,"cancelled");
    study.artifacts[0]!.mesh.positions[0]!+=1;
    assert.equal(analyzeNativeGeometryTopology(study,source,9,"atlas-periodic").status,"invalid");
    const sphere=createAtlasSurfaceDocument(createAtlasReference("sphere")),s=runNativeGeometryStudy(sphere,{levels:[9]});
    assert.notEqual(analyzeNativeGeometryTopology(s,sphere,9,"atlas-periodic").status,"completed");
  });
});
