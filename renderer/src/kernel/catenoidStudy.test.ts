import {estimateCatenoid,pairedCatenoidErrors} from "./catenoidErrors";
import {bindCatenoidMesh,checkCatenoidMesh} from "./catenoidMesh";
import {it,expect} from "vitest";
import {defineCatenoid,catenoidReferenceAt,nativeCatenoid} from "./catenoidStudy";
const input={radius:1,lower:-1,upper:1,unit:"m",azimuth:16,revision:1} as const;
it("pins the chart, principal curvatures, orientation and units at the waist",()=>{
  const study=defineCatenoid(input);
  expect(catenoidReferenceAt(study,0,0)).toEqual({position:[1,0,0],K:-1,H:0,k1:1,k2:-1});
  expect(nativeCatenoid(study)(0,0).K).toBeCloseTo(-1,12);
  expect(nativeCatenoid(study)(2,1).H).toBeCloseTo(0,12);
  expect(()=>catenoidReferenceAt(study,2*Math.PI,0)).toThrow();
  for(const patch of [{radius:0},{radius:-1},{lower:2},{upper:Infinity},{lower:NaN},{revision:0}])
    expect(()=>defineCatenoid({...input,...patch})).toThrow();
  expect(defineCatenoid({...input,unit:"cm"}).hash).not.toBe(study.hash);
});

it("retains the original periodic mesh bytes and excludes the two boundary rings",()=>{
  const study=defineCatenoid(input),linked=bindCatenoidMesh(study);
  expect(linked.binding.vertices.filter(v=>v.eligible)).toHaveLength(112);
  expect(linked.binding.vertices).toHaveLength(144);
  expect(linked.mesh.indices![15*6+1]).toBe(0);
  checkCatenoidMesh(study,linked);
  expect(()=>checkCatenoidMesh({...study,seam:"split"},linked)).toThrow();
  expect(()=>checkCatenoidMesh(defineCatenoid({...input,revision:2}),linked)).toThrow();
  linked.bytes[5]^=1;
  expect(()=>checkCatenoidMesh(study,linked)).toThrow();
  linked.bytes[5]^=1;
  linked.mesh.positions[0]+=1;
  expect(()=>checkCatenoidMesh(study,linked)).toThrow();
});

it("meets the existing dimensionless K and H limits at all nine scales and grids",()=>{
  for(const radius of [.5,1,2]){
    let previous=Infinity;
    for(const azimuth of [16,32,64] as const){
      const study=defineCatenoid({...input,radius,lower:-radius,upper:radius,azimuth});
      const mesh=bindCatenoidMesh(study);
      const r=pairedCatenoidErrors(study,mesh,estimateCatenoid(study,mesh));
      expect(r.status).toBe("passed");
      expect(r.K!.normalizedRmse).toBeLessThan(previous/2);
      previous=r.K!.normalizedRmse;
      expect(r.H!.count).toBe(azimuth*(azimuth/2-1));
      expect(r.rows.filter(row=>row.reason==="boundary")).toHaveLength(2*azimuth);
      expect(r.rows.every(row=>row.sample!.area>0)).toBe(true);
    }
  }
});
it("keeps every failed locator and prevents promotion on missing or shifted data",()=>{
  const study=defineCatenoid(input),mesh=bindCatenoidMesh(study),field=estimateCatenoid(study,mesh);
  field.samples[17].K=Infinity;
  field.samples[18].index=20;
  field.samples[19].valid=false;
  field.samples.splice(20,1);
  const r=pairedCatenoidErrors(study,mesh,field);
  expect(r.status).toBe("failed");
  expect(r.rows).toHaveLength(144);
  expect(r.rows[17].reason).toBe("invalid value");
  expect(r.rows[18].reason).toBe("locator mismatch");
  expect(r.rows[143].reason).toBe("missing");
  expect(r.failed).toBeGreaterThan(3);
  expect(()=>pairedCatenoidErrors(study,mesh,{...field,mesh:"sha256:wrong" as typeof field.mesh})).toThrow();
});

import {inspectCatenoid,catenoidWorkbook} from "./catenoidInspection";
it("pins the same physical sample to the Workbook and explains excluded vertices",()=>{
  const study=defineCatenoid(input),mesh=bindCatenoidMesh(study);
  const r=pairedCatenoidErrors(study,mesh,estimateCatenoid(study,mesh));
  const book=JSON.parse(JSON.stringify(catenoidWorkbook(r,44)));
  expect(JSON.parse(book.stages[1].blocks[0].text)).toEqual(inspectCatenoid(r,44).locator);
  expect(inspectCatenoid(r,0).text.includes("incomplete vertex")).toBe(true);
  expect(()=>inspectCatenoid(r,145)).toThrow();
});

import {runCatenoidFlow,exportCatenoidProject,openCatenoidProject,catenoidParity} from "../projects/catenoidProject";
it("reopens self-contained evidence and applies tolerance only to measured values",()=>{
  const r=runCatenoidFlow(input),raw=exportCatenoidProject(r,22);
  const saved=openCatenoidProject(raw);
  expect(saved.selection.locator.index).toBe(22);
  expect(catenoidParity(saved.report,r)).toBe(true);
  saved.report.rows[22].sample!.K+=1e-12;
  expect(catenoidParity(saved.report,r)).toBe(true);
  saved.report.rows[22].sample!.warning++;
  expect(catenoidParity(saved.report,r)).toBe(false);
  const broken=JSON.parse(raw);broken.resources.pop();
  expect(()=>openCatenoidProject(JSON.stringify(broken))).toThrow();
});

import {curvatureEvidence,reviewCurvature} from "../projects/catenoidReview";
it("requires all three run-bound curvature proofs and keeps changed methods or scope open",()=>{
  const r=runCatenoidFlow(input),raw=exportCatenoidProject(r,22),records=curvatureEvidence(raw);
  expect(reviewCurvature(raw,records)).toBe("C5");
  for(const omitted of records)expect(reviewCurvature(raw,records.filter(p=>p!==omitted))).toBe("open");
  const changed={...r,method:{...r.method,version:"other"}} as unknown as typeof r;
  expect(reviewCurvature(exportCatenoidProject(changed,22),records)).toBe("open");
  expect(reviewCurvature(exportCatenoidProject(runCatenoidFlow({...input,upper:.8}),22),records)).toBe("open");
});
