import {it,expect} from "vitest";
import {closedMeshVolume,exampleBox,meshReferenceRequest,compareMeshReference,Graph2DPointTableStore} from "@math3d/core";
import {meshReferenceSeries,meshReferenceAction,meshReferenceCsv} from "./meshReferenceSeries";
it("GC-121–126 exports signed residuals and preserves gaps, units and plan identity",()=>{
  const mesh=exampleBox(),report=closedMeshVolume(mesh,[0,0,1],16),request=meshReferenceRequest(mesh,report);
  const receipt={method:request.method,provider:"python",version:"fixture",algorithm:"oriented-edge-integral/1",meshChecksum:request.meshChecksum,planId:request.planId,signedVolume:24,rows:request.samples.map((s,i)=>({...s,area:i===0?7:6,perimeter:10}))};
  const c=compareMeshReference(report,request,receipt);
  expect(meshReferenceSeries(c,"area","residual")[0]).toEqual({x:.125,y:-1});
  expect(meshReferenceSeries(c,"cumulative","residual")[0]).toEqual({x:.25,y:-.25});
  expect(meshReferenceCsv(c,"area")).toContain(request.planId);
  expect(meshReferenceCsv(c,"area").trim().split("\r\n")).toHaveLength(17);
  const m=new Map<string,string>(),store=new Graph2DPointTableStore({read:id=>m.get(id)??null,write:(id,raw)=>{m.set(id,raw);}});
  expect(meshReferenceAction(c,"area","residual",store)).toMatchObject({type:"create-point-series",draft:{label:expect.stringContaining("residual")}});
  const gap=compareMeshReference(report,request,{...receipt,rows:receipt.rows.map((r,i)=>i===1?{...r,area:null}:r)});
  expect(meshReferenceSeries(gap,"cumulative","reference").slice(1).every(p=>p.y===null)).toBe(true);
  expect(()=>meshReferenceAction(gap,"area","residual",store)).toThrow("incomplete");
});
