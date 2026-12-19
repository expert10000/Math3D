import {it} from "vitest";
import assert from "node:assert/strict";
import {runNativeCommand} from "../../../packages/core/src/nativeCommands";
import {prepareNativeCurve,graphExamples,runGraphCommand} from "../../../packages/core/src/nativeGraphCommands";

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
  assert.equal(curve("Plot[1/(x-.123),{x,0,1}]").sample(16).segments.length,2);
  assert.equal(curve("Plot[100(x-.123)^2,{x,0,1}]").sample(16).segments.length,1);
  assert.equal(curve("ParametricPlot[{Cos[t],Sin[t]},{t,0,2 Pi}]").sample().segments.length,1);
});
it("rejects unbound names, invalid ranges, options, assignment and oversized plots",()=>{
  for(const s of ["Plot[y,{x,0,1}]","Plot[x,{x,1,1}]","Plot[x,{x,0,1},PlotRange->All]",
    "Plot[Run[x],{x,0,1}]","Plot[a=1,{x,0,1}]","ParametricPlot[{t},{t,0,1}]",
    "Plot[{"+Array(13).fill("x").join(",")+"},{x,0,1}]","Plot["+"x+".repeat(150)+"x,{x,0,1}]"])
    assert.throws(()=>draw(s),s);
});
it("WL055–062 scope directives and distinguish scatter data from connected lines",()=>{
  assert.deepEqual(draw("Graphics[Circle[]]").layers,[{kind:"Circle",center:[0,0],radius:1}]);
  assert.deepEqual(draw("ListPlot[{1,4,9}]").layers,[{kind:"ListPlot",points:[[1,1],[2,4],[3,9]]}]);
  assert.equal(draw("ListLinePlot[{{1,0},{2,1}}]").layers[0].kind,"ListLinePlot");
  const s="Graphics[{RGBColor[1,0,0],{Opacity[1/2],Line[{{0,0},{1,1}}]},Point[{1,2}]}]";
  assert.deepEqual(draw(s).layers,[{kind:"Line",points:[[0,0],[1,1]],color:"#ff0000",opacity:.5},
    {kind:"Point",points:[[1,2]],color:"#ff0000"}]);
  for(const body of ["Circle[{0,0},0]","Opacity[2]","{RGBColor[-1,1,1],Circle[]}",
    "Polygon[{{1,0},{2,1}}]","Point[{1/0,2}]","Line[{1,2}]"])
    assert.throws(()=>draw("Graphics["+body+"]"));
});
it("WL070–071 preserve overlay order and rebind one control without modifying the source",()=>{
  assert.deepEqual(draw(graphExamples[4]).layers.map(l=>l.kind),["Circle","Point"]);
  const s="Manipulate[Show[Plot[a*x,{x,0,1}],Plot[x+a,{x,0,1}]],{a,-1,4}]";
  const first=draw(s),next=runGraphCommand(s,2);
  assert.equal(first.control!.value,-1);
  assert.equal(next.source,s);
  assert.deepEqual(next.layers.map(l=>"expressions" in l&&prepareNativeCurve(l).probe(.5).point),[[.5,1],[.5,2.5]]);
  assert.throws(()=>runGraphCommand(s,5));
  assert.throws(()=>runGraphCommand(s,NaN));
  assert.throws(()=>draw("Manipulate[Plot[x,{x,0,1}],{x,1,2}]"));
  assert.throws(()=>draw("Show[Graphics[Circle[]],Run[1]]"));
});
