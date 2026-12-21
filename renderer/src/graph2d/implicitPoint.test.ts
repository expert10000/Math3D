import {it,expect} from "vitest";
import {inspectPoint,pointReceipt,replayPoint,translateCurve} from "./implicitPoint";

it("GC-25 translates the original polynomial exactly and separates off-curve points",()=>{
  expect(translateCurve("1000000*x^8",1000,0).c[0][0]).toBe(10n**30n);
  expect(inspectPoint("(x^2+y^2)-(1)",0,0)).toMatchObject({kind:"Off curve",residual:"-1"});
  for(const x of [1001,NaN,1.5])expect(()=>inspectPoint("x",x,0)).toThrow();
  expect(()=>inspectPoint("cos(x)",0,0)).toThrow();
});
it("GC-26 gives exact local tangents including vertical ones and line factors",()=>{
  expect(inspectPoint("(x-1)*(y-3)",1,3)).toMatchObject({order:2,kind:"Ordinary node",lines:[{dx:0},{dy:0}]});
  expect(inspectPoint("x^2+y^2",0,0)).toMatchObject({kind:"Isolated real point",lines:[]});
  expect(inspectPoint("x^3-y^4",0,0)).toMatchObject({order:3,kind:"Higher multiplicity"});
  expect(inspectPoint("y^2-2*x^2",0,0)).toMatchObject({discriminant:"8",
    lines:[{dy:expect.closeTo(-Math.SQRT2,14)},{dy:expect.closeTo(Math.SQRT2,14)}]});
  for(const n of [3,4])expect(inspectPoint("y^2-x^"+n,0,0)).toMatchObject({kind:"Repeated tangent"});
});
it("GC-27 checks orientation, rational centers and the full tangent restriction",()=>{
  expect(inspectPoint("x^2+y^2-4",2,0)).toMatchObject({curvature:0.5,center:["0","0"],contact:2});
  expect(inspectPoint("4-x^2-y^2",0,2)).toMatchObject({curvature:-0.5,center:["0","0"]});
  expect(inspectPoint("y-x^2",0,0)).toMatchObject({curvature:-2,center:["0","1/2"]});
  expect(inspectPoint("y-x^3",0,0)).toMatchObject({curvature:0,center:null,contact:3});
  expect(inspectPoint("x*(y+1)",0,0)).toMatchObject({contact:null});
});
it("GC-29 rejects changed evidence, version, equation or excess bytes before restoring a point",()=>{
  const source="x*y", json=pointReceipt(source,0,0);
  expect(replayPoint(json,source)).toEqual({x:0,y:0});
  expect(()=>replayPoint(json,"x+y")).toThrow();
  for(const bad of [json.replace("node","cusp"),json.replace("/1","/2")," ".repeat(33000),"{"])
    expect(()=>replayPoint(bad,source)).toThrow();
});
