import {it} from "vitest";
import assert from "node:assert/strict";
import {runNativeCommand} from "../../../packages/core/src/nativeCommands";
import {solidExamples,solidMeasures} from "../../../packages/core/src/nativeSolidCommands";

const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-10,a+" vs "+b);
function scene(source:string){
  const r=runNativeCommand(source);
  if(!r||typeof r!=="object"||!("objects" in r))throw Error("Expected a solid scene.");
  return r;
}
it("WL064–067 build immutable-by-value scenes and measure primitive solids",()=>{
  assert.deepEqual(scene("Graphics3D[Sphere[]]").objects,scene("Sphere[]").objects);
  const sphere=scene("Sphere[{1,2,3},2]").objects[0];
  near(solidMeasures(sphere)!.area,16*Math.PI);
  assert.deepEqual(sphere.center,[1,2,3]);
  assert.equal(solidMeasures(scene("Cuboid[{0,0,0},{1,2,3}]").objects[0])!.volume,6);
  assert.equal(scene(solidExamples[0]).objects.length,2);
  const [red,plain]=scene("Graphics3D[{{RGBColor[1,0,0],Sphere[]},Cuboid[]}]").objects;
  assert.equal(red.color,"#ff0000");assert.equal(plain.color,undefined);
  for(const bad of ["Sphere[{0,0,0},-1]","Sphere[{0,0}]","Cuboid[{0,0,0},{1,1,0}]","Graphics3D[Run[1]]","Sphere[];1"])
    assert.throws(()=>scene(bad));
});
it("resolves arbitrary axes, cone centroid and ordered planar primitives",()=>{
  const [cylinder,cone]=scene(solidExamples[1]).objects;
  near(solidMeasures(cylinder)!.volume,2*Math.PI);
  near(solidMeasures(cone)!.centroid[2],2.5);
  const diagonal=scene("Cone[{{0,0,0},{3,4,0}},2]").objects[0];
  near(solidMeasures(diagonal)!.centroid[1],1);
  assert.deepEqual(scene(solidExamples[2]).objects.map(x=>x.shape),["Tube","Point","Polygon"]);
  assert.equal(solidMeasures(scene("Line[{{0,0,0},{1,2,3}}]").objects[0]),null);
  for(const s of ["Cylinder[{{0,0,0},{0,0,0}}]","Tube[{{1,0,0},{0,0,0}},0]",
    "Polygon[{{0,0,0},{1,0,0},{1,1,1},{0,1,0}}]","Line[{{1,2,3}}]"])assert.throws(()=>scene(s));
});
