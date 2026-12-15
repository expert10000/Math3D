import {describe,it} from "vitest";
import assert from "node:assert/strict";
import {createAtlasReference,createAtlasSurfaceDocument,parseSurfaceDocument,serializeSurfaceDocument,updateAtlasSurfaceDocument,
  prepareSurfaceDocumentDifferential,structuralHash} from "@math3d/core";
import {runNativeGeometryStudy,nativeStudyMeshMatches,nativeGeometryStudyJson,nativeGeometryStudyCsv} from "./nativeGeometryStudy";
import {nativeGeometryStudySource} from "../geometry/nativeGeometryStudySource";

const plane=()=>createAtlasSurfaceDocument(createAtlasReference("plane"));
const near=(a:number,b:number,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<=tolerance*Math.max(1,Math.abs(b)),String(a)+" vs "+String(b));
const reject=(fn:()=>unknown)=>{let rejected=false;try{fn();}catch{rejected=true;}assert.ok(rejected);};

describe("MK-D07 shared native geometry study",()=>{
  it("uses the same interior UV samples across three nested plane refinements, excludes chart boundaries and reproduces all resource checksums",()=>{
    const source=plane(),result=runNativeGeometryStudy(source),report=result.report;
    assert.equal(report.status,"completed");assert.equal(report.levels.length,3);assert.equal(report.commonSamples,49);
    for(const level of report.levels){
      assert.equal(level.compared,(level.side-2)**2);assert.equal(level.commonK?.count,49);assert.equal(level.commonH?.count,49);
      near(level.commonK!.rmse,0,1e-4);near(level.commonH!.rmse,0,1e-4);
      assert.equal(level.cells[0]!.status,"boundary");assert.ok(level.meshChecksum);
      assert.ok(nativeStudyMeshMatches(result,source,level.side,level.meshChecksum));
    }
    assert.equal(report.directions.length,0); // plane is umbilic
  });
  it("reports curvature convergence on identical torus UVs, native direction glyphs and reproducible binary evidence",()=>{
    const source=createAtlasSurfaceDocument(createAtlasReference("torus"));
    const study=runNativeGeometryStudy(source),report=study.report;
    assert.equal(report.levels.length,3);assert.ok(report.commonSamples>0);
    assert.ok(report.levels[2]!.commonK!.rmse<report.levels[0]!.commonK!.rmse);
    assert.ok(report.levels[2]!.commonH!.rmse<report.levels[0]!.commonH!.rmse);
    assert.ok(report.directions.length>0);
    for(const g of report.directions){
      near(Math.hypot(...g.directions[0]),1);near(Math.hypot(...g.directions[1]),1);
      near(g.directions[0].reduce((sum,x,i)=>sum+x*g.directions[1][i]!,0),0);
    }
    const reopened=parseSurfaceDocument(serializeSurfaceDocument(source));
    const replay=runNativeGeometryStudy(reopened);
    assert.equal(replay.reportHash,study.reportHash);
    assert.equal(nativeGeometryStudyJson(replay),nativeGeometryStudyJson(study));
    assert.ok(nativeGeometryStudyCsv(replay).startsWith("side,cell,u,v,status,mesh_vertex"));
  });
  it("integrates and records a planar geodesic in world coordinates with bounded speed drift",()=>{
    const source=plane(),study=runNativeGeometryStudy(source,{levels:[9],geodesic:{initial:[0,0],velocity:[.2,.1],duration:1}});
    const path=study.report.geodesic;assert.ok(path);assert.equal(path.status,"completed");
    const final=path.trajectory.at(-1)!;near(final.parameters[0],.2);near(final.parameters[1],.1);
    near(final.position[2],.4*.2-.25*.1);assert.ok(path.maxRelativeSpeedDrift!<1e-8);
  });
  it("detects stale source generations, corrupted resource evidence and report mutations",()=>{
    const source=createAtlasSurfaceDocument(createAtlasReference("cylinder")),study=runNativeGeometryStudy(source,{levels:[9]});
    const checksum=study.report.levels[0]!.meshChecksum!;assert.ok(nativeStudyMeshMatches(study,source,9,checksum));
    const updated=updateAtlasSurfaceDocument(source,createAtlasReference("cylinder",{R:2}));
    assert.equal(nativeStudyMeshMatches(study,updated,9,checksum),false);
    assert.equal(nativeStudyMeshMatches(study,source,9,"sha256:wrong"),false);
    const data=study.artifacts[0]!.mesh.positions;data[0]=data[0]!+.5;
    assert.equal(nativeStudyMeshMatches(study,source,9,checksum),false);
    assert.equal(nativeStudyMeshMatches({...study,reportHash:structuralHash("forged")},source,9,checksum),false);
  });
  it("honors aggregate budget and cancellation, and never qualifies an unfinished mesh",()=>{
    const cancelled=runNativeGeometryStudy(plane(),{}, {shouldCancel:()=>true});
    assert.equal(cancelled.report.status,"cancelled");assert.equal(cancelled.artifacts.length,0);
    const limited=runNativeGeometryStudy(plane(),{maxEvaluations:1});
    assert.equal(limited.report.status,"limit");assert.equal(limited.artifacts.length,0);
    reject(()=>runNativeGeometryStudy(plane(),{levels:[33,9]}));
    reject(()=>runNativeGeometryStudy(plane(),{maxWork:Infinity}));
  });
  it("creates a checked Geometry world chart, reuses it as a Surface, and rejects unrelated exact geometry",()=>{
    const object={id:"geometry-plane",name:"Rotated Plane",type:"plane",params:{axis:"xy"},
      transform:{position:{x:1,y:2,z:3},rotation:{x:0,y:0,z:90},scale:{x:2,y:3,z:1}}};
    const axis={min:-1,max:1,periodic:false};
    const exact={domain:{u:axis,v:axis},orientation:{sign:1 as const},units:{position:"scene-unit"},
      evaluate:(u:number,v:number)=>[1-3*v,2+2*u,3] as const};
    const source=nativeGeometryStudySource(object,2,exact);assert.ok(source);
    assert.equal(source.identity.revision,3);assert.equal(source.source.parameters.geometryObjectId,object.id);
    const p=prepareSurfaceDocumentDifferential(source);assert.equal(p.status,"ready");if(p.status!=="ready")return;
    const d=p.plan.evaluate([.25,.4],{method:"automatic"});assert.ok(d.position);d.position.forEach((v,i)=>near(v,exact.evaluate(.25,.4)[i]!));
    const result=runNativeGeometryStudy(source,{levels:[9]});assert.equal(result.report.status,"completed");
    assert.equal(nativeGeometryStudySource(object,2,{...exact,evaluate:()=>[9,9,9]}),null);
    assert.equal(nativeGeometryStudySource({...object,type:"box"},2,exact),null);
  });
});
