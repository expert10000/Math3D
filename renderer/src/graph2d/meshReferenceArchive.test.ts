import {it,expect} from "vitest";
import {closedMeshVolume,exampleBox,meshReferenceRequest,nativeMeshConvergence,sha256Checksum} from "@math3d/core";
import {saveMeshReferenceArchive,replayMeshReferenceArchive,type ReferenceState} from "./meshReferenceArchive";
it("GUX-67–72 replays exact mesh, receipts, comparison and convergence with tamper refusal",()=>{
  const mesh=exampleBox(),report=closedMeshVolume(mesh,[0,0,1],16),request=meshReferenceRequest(mesh,report);
  const view={mesh,report,index:5,metric:"cumulative" as const};
  const state:ReferenceState={provider:"sage",metric:"perimeter",mode:"residual",receipts:{sage:{method:request.method,provider:"sage",algorithm:"oriented-edge-integral/1",version:"TEST FIXTURE",meshChecksum:request.meshChecksum,planId:request.planId,signedVolume:24,rows:request.samples.map(r=>({...r,area:6,perimeter:10}))}},convergence:nativeMeshConvergence(mesh,[0,0,1])};
  const raw=saveMeshReferenceArchive(view,state),restored=replayMeshReferenceArchive(raw);
  expect(restored.reference).toEqual(state);
  expect(saveMeshReferenceArchive(restored,restored.reference)).toBe(raw);
  const a=JSON.parse(raw);a.payload.summaries.sage.counts.agreement=0;
  expect(()=>replayMeshReferenceArchive(JSON.stringify(a))).toThrow("checksum");
  a.checksum=sha256Checksum(new TextEncoder().encode(JSON.stringify(a.payload)));
  expect(()=>replayMeshReferenceArchive(JSON.stringify(a))).toThrow("recomputed");
  const b=JSON.parse(raw);b.payload.platformEvidence.windowsInstalled="passed";
  b.checksum=sha256Checksum(new TextEncoder().encode(JSON.stringify(b.payload)));
  expect(()=>replayMeshReferenceArchive(JSON.stringify(b))).toThrow("provenance");
});
