import { expect, it } from "vitest";
import { applyGraph2DAuthoring, createEmptyGraph2DDocument, createGraph2DDocument } from "@math3d/core";
const style = { color: "#2563eb", visible: true, lineWidth: 2, lineStyle: "solid" as const };
const interval = { min: 0, max: 2 * Math.PI };
const scene = (xExpression = "3*cos(t)", yExpression = "2*sin(t)", includeMin = true) =>
  createGraph2DDocument({ ...applyGraph2DAuthoring(createEmptyGraph2DDocument("parametric-area"), { type: "create-parametric", draft: {
    label: "Loop", xExpression, yExpression, domain: { ...interval, includeMin, includeMax: true }, style } }), stableKey: "parametric-area" });
import {inspectGraphVisit} from "@math3d/core";
it("GC-13 uses the oriented visit, including vertical and stationary tangents",()=>{
  function at(doc:ReturnType<typeof scene>,coordinate:number){
    return inspectGraphVisit(doc,{objectId:doc.source.objects[0]!.id,coordinate}).visit!;
  }
  const circle=scene("cos(t)","sin(t)");
  expect(at(circle,0)).toMatchObject({slope:null,tangent:{x:0,y:1}});
  const eight=scene("sin(t)","sin(2*t)");
  expect(at(eight,0).slope).toBeCloseTo(2);
  expect(at(eight,Math.PI).slope).toBeCloseTo(-2);
  expect(at(scene("t^2","t^3"),0).tangent).toBeNull();
  expect(()=>at(scene("t","t",false),0)).toThrow();
});
