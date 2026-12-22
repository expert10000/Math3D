import { expect, it } from "vitest";
import { closedMeshVolume, exampleBox, Graph2DPointTableStore } from "@math3d/core";
import { closedMeshAction, closedMeshCsv, closedMeshRows, closedMeshSeries } from "./closedMeshSeries";
it("GC-115–120 preserves ordered rows and exact upper-bound cumulative samples",()=>{
  const r=closedMeshVolume(exampleBox(),[0,0,1],16);
  const rows=closedMeshRows(r), values=closedMeshSeries(r,"cumulative");
  expect(values[0]).toEqual({x:.25,y:1.5});
  expect(values.at(-1)).toEqual({x:4,y:24});
  expect(rows.every(p=>p.area===6&&p.width===.25)).toBe(true);
  expect(closedMeshCsv(r).trim().split("\r\n")).toHaveLength(17);
  const memory=new Map<string,string>(), store=new Graph2DPointTableStore({read:id=>memory.get(id)??null,write:(id,raw)=>{memory.set(id,raw);}});
  const a=closedMeshAction(r,"area",store), b=closedMeshAction(r,"cumulative",store);
  expect(a).toMatchObject({type:"create-point-series",draft:{mode:"line",label:expect.stringContaining("Area")}});
  expect(b).not.toEqual(a);
  const incomplete={...r,rows:r.rows.map((p,i)=>i===1?{...p,area:null,contribution:null}:p)};
  expect(closedMeshSeries(incomplete,"cumulative").slice(1).every(p=>p.y===null)).toBe(true);
  expect(()=>closedMeshAction(incomplete,"area",store)).toThrow();
});
