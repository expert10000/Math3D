import {it} from "vitest";
import assert from "node:assert/strict";
import {runNativeCommand} from "../../../packages/core/src/nativeCommands";
import {prepareNativeCurve,graphExamples} from "../../../packages/core/src/nativeGraphCommands";

function draw(source:string){
  const r=runNativeCommand(source);
  if(!r||typeof r!=="object"||!("kind" in r)||r.kind!=="Graphics")throw Error("Expected graphics.");
  return r;
}
function curve(source:string,index=0){
  const layer=draw(source).layers[index];
  if(!("expressions" in layer))throw Error("Expected a curve.");
  return prepareNativeCurve(layer);
}
it("WL053–054 hold local variables, explicit products and natural logarithms",()=>{
  const source="Plot[{-q^2,Log[q],2 q},{q,1,2 Pi}]";
  assert.equal(draw(source).layers.length,3);
  assert.deepEqual(curve(source).probe(2),{point:[2,-4],tangent:[1,-4]});
  assert.equal(curve(source,1).probe(2).point![1],Math.log(2));
  assert.equal(curve(source,2).probe(2).point![1],4);
  assert.throws(()=>curve(source).probe(0));
  assert.equal(curve("Plot[Abs[x],{x,-1,1}]").probe(0).tangent,null);
});
it("WL063 evaluates parametric tangents and leaves undefined samples disconnected",()=>{
  assert.deepEqual(curve(graphExamples[1]).probe(0),{point:[1,0],tangent:[0,2]});
  const p=curve("Plot[1/x,{x,-1,1}]");
  assert.equal(p.sample(16).missing,1);
  assert.equal(p.sample(15).segments.length,2);
  assert.throws(()=>p.sample(513));
});
it("rejects unbound names, invalid ranges, options, assignment and oversized plots",()=>{
  for(const s of ["Plot[y,{x,0,1}]","Plot[x,{x,1,1}]","Plot[x,{x,0,1},PlotRange->All]",
    "Plot[Run[x],{x,0,1}]","Plot[a=1,{x,0,1}]","ParametricPlot[{t},{t,0,1}]",
    "Plot[{"+Array(13).fill("x").join(",")+"},{x,0,1}]","Plot["+"x+".repeat(150)+"x,{x,0,1}]"])
    assert.throws(()=>draw(s),s);
});
