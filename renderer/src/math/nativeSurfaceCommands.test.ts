import {it} from "vitest";
import assert from "node:assert/strict";
import {runNativeCommand} from "../../../packages/core/src/nativeCommands";
import {nativeTorusPlot,prepareNativeSurface,surfaceExamples} from "../../../packages/core/src/nativeSurfaceCommands";
import {createAtlasReference,createAtlasSurfaceDocument} from "../../../packages/core/src/mathematicalSurfaceAtlas";
import {parseSurfaceDocument,serializeSurfaceDocument} from "../../../packages/core/src/surfaceDocument";

const near=(x:unknown,y:number)=>assert.ok(typeof x==="number"&&Math.abs(x-y)<1e-10,String(x)+" vs "+y);
function draw(source:string){
  const value=runNativeCommand(source);
  if(!value||typeof value!=="object"||!("kind" in value)||value.kind!=="Graphics3D"||!("document" in value))
    throw Error("Expected an analytic Graphics3D plot.");
  return value;
}
it("WL069 retains an editable analytic patch and reconstructs the probe after serialization",()=>{
  const plot=draw(surfaceExamples[2]),text=serializeSurfaceDocument(plot.document);
  const reopened=parseSurfaceDocument(text),plan=prepareNativeSurface(reopened);
  assert.deepEqual(plan.probe([.5,.5]).position,[.5,.5,.25]);
  near(plan.probe([.5,.5]).K,-4/9);
  assert.equal(serializeSurfaceDocument(reopened),text);
  assert.equal(plan.sample(9).faces.length,64);
  assert.equal(plan.sample(17).faces.length,256);
  assert.deepEqual(runNativeCommand("M3DSurfacePoint["+plot.source+",{1/2,1/2}]"),[.5,.5,.25]);
});
it("matches independent Atlas constructions for torus and catenoid, including orientation",()=>{
  for(const [i,reference] of [createAtlasReference("torus",{R:3,r:1}),createAtlasReference("catenoid",{a:1})].entries()){
    const command=prepareNativeSurface(draw(surfaceExamples[i]).document);
    const atlas=prepareNativeSurface(createAtlasSurfaceDocument(reference));
    for(const v of i===0?[0,Math.PI/2,Math.PI,3*Math.PI/2,2*Math.PI]:[-1,0,1]){
      const a=command.probe([.42,v]),b=atlas.probe([.42,v]);
      a.position!.forEach((value,k)=>near(value,b.position![k]));
      a.normal!.forEach((value,k)=>near(value,b.normal![k]));
      near(a.K,i===0?Math.cos(v)/(3+Math.cos(v)):-1/Math.cosh(v)**4);
      near(a.H,b.H!);near(a.area,b.area!);
    }
  }
  near(runNativeCommand("M3DCurvature["+surfaceExamples[0]+",{0,Pi}]"),-.5);
  near(runNativeCommand("M3DMeanCurvature["+surfaceExamples[1]+",{Pi,0}]"),0);
  const preset=nativeTorusPlot(5,2);
  near(prepareNativeSurface(draw(preset.source).document).probe([0,0]).K,1/14);
  assert.throws(()=>nativeTorusPlot(1,1));
});
it("supports scoped Plot3D variables and omits faces touching undefined samples",()=>{
  const surface=prepareNativeSurface(draw("Plot3D[-x^2 + 2 y + Log[x],{x,1,3},{y,-1,1}]").document);
  near(surface.probe([2,1]).position![2],-2+Math.log(2));
  const grid=prepareNativeSurface(draw("Plot3D[1/x,{x,-1,1},{y,-1,1}]").document).sample(9);
  assert.equal(grid.missing,9);assert.equal(grid.faces.length,48);
  const line=prepareNativeSurface(draw("ParametricPlot3D[{u,u,0},{u,0,1},{v,0,1}]").document);
  assert.equal(line.probe([0,0]).K,null);
  assert.throws(()=>line.sample(32));
});
it("rejects malformed, unsupported and effectful commands without falling back to another parser",()=>{
  for(const s of ["Plot3D[x,{x,0,1},{x,0,1}]","Plot3D[y,{x,1,0},{y,0,1}]","Plot3D[z,{x,0,1},{y,0,1}]",
    "Plot3D[x,{x,1/0,1},{y,0,1}]","Plot3D[sin[x],{x,0,1},{y,0,1}]","Plot3D[x,{x,0,1},{y,0,1},ColorFunction->Red]",
    "ParametricPlot3D[{t,t,t},{t,0,1}]","Plot3D[Run[x],{x,0,1},{y,0,1}]",surfaceExamples[0]+";1",
    "M3DCurvature["+surfaceExamples[0]+",{9,9}]","Plot3D["+"(".repeat(45)+"x"+")".repeat(45)+",{x,0,1},{y,0,1}]"])
    assert.throws(()=>runNativeCommand(s),s);
});
