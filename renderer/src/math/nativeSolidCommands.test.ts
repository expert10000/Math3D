import {solidTriangles,solidMeshData} from "../../../packages/core/src/nativeSolidMesh";
import {it} from "vitest";
import assert from "node:assert/strict";
import {runNativeCommand} from "../../../packages/core/src/nativeCommands";
import {solidExamples,solidMeasures,runSolidCommand} from "../../../packages/core/src/nativeSolidCommands";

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
it("nests transforms in order, shares one pivot across a group and rebinds a radius",()=>{
  const [a,b]=scene("Rotate[{Sphere[],Sphere[{4,0,0},1]},Pi/2,{0,0,1}]").objects;
  near(a.center[1],-2);near(b.center[1],2);
  const [c]=scene("Translate[Rotate[Scale[Sphere[{2,0,0},1],3],Pi/2,{0,0,2},{0,0,0}],{1,1,1}]").objects;
  near(c.center[0],1);near(c.center[1],3);near(c.size[0],6);
  assert.equal(scene(solidExamples[3]).objects.length,2);
  near(runSolidCommand(solidExamples[4],4).objects[0].size[0],8);
  assert.throws(()=>runSolidCommand(solidExamples[4],6));
  assert.throws(()=>scene("Rotate[Sphere[],Pi,{0,0,0}]"));
  assert.throws(()=>scene("Show[Graphics3D[Sphere[]],Graphics[Circle[]]]"));
});
it("emits closed consistently wound solid meshes and offsets combined indices",()=>{
  for(const obj of [...scene(solidExamples[0]).objects,...scene(solidExamples[1]).objects,scene(solidExamples[2]).objects[0]]){
    const {vertices,faces}=solidTriangles(obj,32);
    const edges=new Set<string>();
    let volume=0;
    for(const f of faces){
      const [[a,b,c],[d,e,g],[x,y,z]]=f.map(i=>vertices[i]);
      volume+=(a*(e*z-g*y)+b*(g*x-d*z)+c*(d*y-e*x))/6;
      f.forEach((i,j)=>{const key=i+"/"+f[(j+1)%3];assert.ok(!edges.has(key));edges.add(key);});
    }
    for(const e of edges)assert.ok(edges.has(e.split("/").reverse().join("/")));
    const m=solidMeasures(obj);
    if(m)assert.ok(Math.abs(volume/m.volume-1)<.02);
  }
  const mesh=solidMeshData(scene(solidExamples[0]).objects);
  assert.equal(Math.max(...mesh.indices)+1,mesh.positions.length/3);
});
