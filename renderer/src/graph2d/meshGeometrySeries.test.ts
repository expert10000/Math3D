import {it,expect} from "vitest";
import {diagnoseMeshGeometry,combineIndexedMeshes,exampleBox,Graph2DPointTableStore} from "@math3d/core";
import {geometryIssueRows,geometryIssueSeries,geometryIssueAction,geometryIssueCsv} from "./meshGeometrySeries";
it("GC-127–132 creates ordered diagnostic point snapshots, filters component/class and retains source evidence",()=>{
  const mesh=combineIndexedMeshes(exampleBox(),exampleBox(),[1,.5,1]),r=diagnoseMeshGeometry(mesh);
  const selected=geometryIssueRows(r,"crossing",1),points=geometryIssueSeries(r,"crossing",1);
  expect(points.length).toBeGreaterThan(0);
  expect(points.every(p=>p.x<p.y&&p.classification==="crossing")).toBe(true);
  expect(points.map(p=>p.id)).toEqual(selected.map(i=>i.id));
  const map=new Map<string,string>(),store=new Graph2DPointTableStore({read:id=>map.get(id)??null,write:(id,raw)=>{map.set(id,raw);}});
  expect(geometryIssueAction(r,"crossing",1,store)).toMatchObject({type:"create-point-series",draft:{mode:"points",label:expect.stringContaining(r.meshChecksum.slice(-8))}});
  const csv=geometryIssueCsv(r);
  expect(csv).toContain(r.meshChecksum);expect(csv).toContain("crossing");expect(csv.trim().split("\r\n")).toHaveLength(r.issues.length+2);
  const partial=diagnoseMeshGeometry(mesh,1);
  expect(()=>geometryIssueAction(partial,"all",null,store)).toThrow("incomplete");
  expect(geometryIssueCsv(partial)).toContain(",false,false,");
  expect(()=>geometryIssueAction({...r,truncated:true},"all",null,store)).toThrow("capped");
});
