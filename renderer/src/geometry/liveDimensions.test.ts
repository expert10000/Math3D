import { describe, expect, it } from "vitest";
import { BoxGeometry, PlaneGeometry, Vector3 } from "three";
import { createGeometryDocument, geometryDocumentFromSceneDocument } from "@math3d/core";
import { geometryEditorSeed, geometrySourceFromEditor } from "../projects/nativeGeometryRestore";
import { DIMENSIONS, measure, restoreDimensions, topology, type Dimension, type Source, type Tool } from "./liveDimensions";
import { createGeometryObject } from "./proceduralObjects";

function box(x=0,size=2,g=new BoxGeometry(size,size,size)):Source {
  const object=createGeometryObject("box","box");
  object.transform.position.x=x;
  g.translate(x,0,0);
  return {object,mesh:{positions:new Float32Array(g.attributes.position.array),indices:new Uint32Array(g.index!.array)}};
}
const ref=(id:string,...indices:number[])=>({id,indices});
const a=ref("A"), b=ref("B");
const distance:Dimension={id:"d",tool:"Point distance",refs:[a,b]};
const circle:Dimension={id:"c",tool:"Circle by dimension",refs:[a],driver:"d"};
function sample(tool:Tool,A:Source,B=box(5),refs=[a]) {
  return measure([{id:"m",tool,refs,density:3}],id=>id==="A"?A:B)[0];
}
describe("live dimensions",()=>{
  it("reopens definitions, recomputes the dependent circle and drops missing inputs",()=>{
    const initial=geometryDocumentFromSceneDocument({id:"scene",title:"Test",createdAt:0,updatedAt:0,
      objects:["A","B"].map(id=>createGeometryObject("box",id)),extensions:{[DIMENSIONS]:JSON.parse(JSON.stringify([distance,circle]))}});
    const fresh=createGeometryDocument({source:geometrySourceFromEditor(initial,initial)});
    const saved=JSON.parse(JSON.stringify(fresh));
    expect(geometryEditorSeed(saved).objects).toHaveLength(2);
    const defs=restoreDimensions(saved.source.extensions[DIMENSIONS]);
    for(const n of [3,5]) {
      const result=measure(defs,id=>box(id==="A"?0:n));
      expect(result[0].reading?.value).toBe(n);
      expect(result[1].reading?.lines[0][0].x).toBe(n);
    }
    expect(measure(defs,id=>id==="A"?box():null).every(x=>!x.reading)).toBe(true);
    expect(geometrySourceFromEditor(fresh,createGeometryDocument({source:{...fresh.source,extensions:{}}})).extensions[DIMENSIONS]).toBeUndefined();
  });
  it("rejects malformed, duplicate and stale references",()=>{
    expect(restoreDimensions([null,{},distance,distance,{...circle,refs:[null]}])).toEqual([distance]);
    const old=topology(box().mesh);
    expect(sample("Coordinates",box(0,1,new PlaneGeometry()),box(),[{...ref("A",0),topology:old}]).text).toContain("Topology");
  });
  it("computes skew, parallel and projected distances and vector markers",()=>{
    const A=box();
    A.mesh={positions:new Float32Array([0,0,0, 1,0,0, 0,1,0, 0,0,3, 0,1,3, 1,0,3]),indices:new Uint32Array([0,1,2,0,1,3])};
    const edge=ref("A",0,1), other=ref("A",0,2);
    const val=(t:Tool,...refs:typeof a[])=>sample(t,A,A,refs).reading?.value;
    expect(val("Point to plane",ref("A",3),ref("A",0))).toBe(3);
    expect(val("Point to line",ref("A",4),edge)).toBeCloseTo(Math.sqrt(10));
    expect(val("Line distance",edge,ref("A",3,4))).toBe(3);
    expect(val("Line distance",edge,ref("A",3,5))).toBe(3);
    expect(val("Vector angle",edge,other)).toBe(90);
    expect(val("Dihedral angle",ref("A",0),ref("A",1))).toBe(90);
    expect(val("Right angle",edge,other)).toBe("90°");
    expect(val("Perpendicular",edge,other)).toBe("⊥");
    expect(val("Equal length",edge,other)).toBe("≅");
    expect(val("Parallel",edge,ref("A",3,5))).toBe("∥");
    expect(val("Parallel",edge,other)).toBe("Unsatisfied");
    expect(val("Face area",ref("A",0))).toBe(.5);
    expect(val("Segment length",edge)).toBe(1);
    expect(val("Vector angle",ref("A",0,0),other)).toBeUndefined();
  });
  it("integrates volume, centroid, area and density-scaled central moments away from the origin",()=>{
    const A=box(1234);
    expect(sample("Volume",A).reading?.value).toBeCloseTo(8);
    expect(sample("Surface area",A).reading?.value).toBeCloseTo(24);
    for(const t of ["Centre of mass","Surface centroid","Solid centroid"] as const)
      expect((sample(t,A).reading?.value as Vector3).x).toBeCloseTo(1234);
    expect((sample("Moment of inertia",A).reading?.value as Vector3).z).toBeCloseTo(16);
    const sheet=box(0,1,new PlaneGeometry(2,3));
    expect(sample("Perimeter",sheet).reading?.value).toBeCloseTo(10);
    expect(sample("Volume",sheet).text).toContain("closed");
  });
  it("distinguishes world and object bounds",()=>{
    const A=box(0,1,new BoxGeometry(2,4,1).rotateZ(Math.PI/4));
    A.object.transform.rotation.z=45;
    expect((sample("Oriented box",A).reading?.value as Vector3).x).toBeCloseTo(2);
    expect((sample("Axis-aligned box",A).reading?.value as Vector3).x).toBeCloseTo(3*Math.SQRT2);
  });
  it("compares boundary distance and solid clearance",()=>{
    for(const [x,size,gap,clear] of [[5,2,3,3],[0,1,.5,0],[1,2,0,0]]) {
      const A=box(), B=box(x,size);
      expect(sample("Minimum distance",A,B,[a,b]).reading?.value).toBeCloseTo(gap);
      expect(sample("Clearance",A,B,[a,b]).reading?.value).toBeCloseTo(clear);
    }
  });
  it("uses analytic sphere properties and samples constructed curves",()=>{
    const A=box();
    A.object=createGeometryObject("sphere","A");
    expect(sample("Radius",A).reading?.value).toBe(1);
    expect(sample("Diameter",A).reading?.value).toBe(2);
    expect(sample("Volume",A).reading?.value).toBeCloseTo(4*Math.PI/3);
    A.object=createGeometryObject("constructed","A");
    A.object.params!.constructionKind="curve-bezier";
    expect(sample("Curve length",A).reading?.value).toBeGreaterThan(0);
  });
});
