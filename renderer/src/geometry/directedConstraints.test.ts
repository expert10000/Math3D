import { describe, expect, it } from "vitest";
import { createGeometryDocument, geometryDocumentFromSceneDocument } from "@math3d/core";
import { createGeometryObject, geometryConstructedCurveSource, type GeometryObject } from "./proceduralObjects";
import { CONSTRAINTS, restoreConstraints, solveDirectedConstraints, type DirectedConstraint, type ConstraintKind } from "./directedConstraints";
import { geometrySourceFromEditor, geometryEditorSeed } from "../projects/nativeGeometryRestore";

const obj=(type:GeometryObject["type"],id:string,x=0,y=0,z=0)=>{
  const o=createGeometryObject(type,id);o.transform.position={x,y,z};return o;
};
const constraint=(kind:ConstraintKind,extra:Partial<DirectedConstraint>={}):DirectedConstraint=>({
  id:kind,kind,target:"a",source:"b",enabled:true,mode:"drive",...extra,
});
const position=(o:GeometryObject)=>Object.values(o.transform.position);
const close=(a:number[],b:number[])=>a.forEach((v,i)=>expect(v).toBeCloseTo(b[i],7));

describe("directed procedural constraints",()=>{
  it("drives a chain independently of definition order and is idempotent",()=>{
    const a=obj("sphere","a"), b=obj("sphere","b",3), c=obj("sphere","c",1,2,3);
    const defs=[constraint("Coincident"),constraint("Coincident",{id:"cb",target:"b",source:"c"})];
    const r=solveDirectedConstraints([a,b,c],defs);
    expect(r.rows.map(x=>x.state)).toEqual(["Satisfied","Satisfied"]);
    close(position(r.objects[0]),[1,2,3]);
    const second=solveDirectedConstraints(r.objects,defs);
    expect(second.objects.every((o,i)=>o===r.objects[i])).toBe(true);
    c.transform.position.x=8;
    expect(solveDirectedConstraints([a,b,c],defs).objects[0].transform.position.x).toBe(8);
  });
  it("solves a sphere fixed radius before plane tangency with correct orientation",()=>{
    const a=obj("sphere","a",2,4,10),b=obj("plane","b",0,1,0);
    b.params.axis="xz";
    const defs=[constraint("Tangent"),constraint("Fixed radius",{value:2})];
    const r=solveDirectedConstraints([a,b],defs);
    close(position(r.objects[0]),[2,3,10]);
    expect(r.objects[0].transform.scale.x).toBe(2);
    expect(r.degrees[0].remaining).toBe(5);
    expect(r.rows.every(x=>x.state==="Satisfied")).toBe(true);
    expect(r.rows[0].residual).toBeLessThan(1e-8);
    expect(solveDirectedConstraints(r.objects,[constraint("Tangent",{side:-1})]).objects[0].transform.position.y).toBeCloseTo(-1);
  });
  it("supports external sphere tangency, concentricity and equal radius",()=>{
    const a=obj("sphere","a",7),b=obj("sphere","b");
    b.params.radius=3;
    const r=solveDirectedConstraints([a,b],[constraint("Equal radius"),constraint("Tangent")]);
    expect(r.objects[0].transform.position.x).toBeCloseTo(6);
    expect(r.objects[0].transform.scale.x).toBeCloseTo(3);
    const r2=solveDirectedConstraints(r.objects,[constraint("Concentric")]);
    close(position(r2.objects[0]),[0,0,0]);
  });
  it("supports collinear, coplanar, parallel, perpendicular and fixed angle drivers",()=>{
    const a=obj("plane","a",1,2,3),b=obj("plane","b");
    a.transform.rotation={x:22,y:15,z:72};
    for(const kind of ["Collinear","Coplanar","Parallel","Perpendicular","Fixed angle"] as const) {
      const defs=[constraint(kind,{value:35})];
      const r=solveDirectedConstraints([a,b],defs);
      expect(r.rows[0].state).toBe("Satisfied");
      expect(r.rows[0].angularResidual).toBeLessThan(1e-6);
      if(kind==="Collinear") close(position(r.objects[0]),[1,0,0]);
      if(kind==="Coplanar") close(position(r.objects[0]),[1,2,0]);
    }
  });
  it("reports all seven directed frame DOF removed by independent channels",()=>{
    const a=obj("sphere","a"),b=obj("sphere","b",1,2,3);
    b.transform.rotation.z=35;
    const r=solveDirectedConstraints([a,b],[constraint("Coincident"),constraint("Match orientation"),constraint("Fixed radius",{value:2})]);
    expect(r.degrees[0].remaining).toBe(0);
    expect(r.degrees[1].remaining).toBe(7);
  });
  it("supports symmetric origin, fixed distance, axis alignment and equal width",()=>{
    const a=obj("box","a",3,7,10),b=obj("box","b",0,0,4),m=obj("plane","m");
    b.params.width=4;
    close(position(solveDirectedConstraints([a,b,m],[constraint("Symmetric",{mirror:"m"})]).objects[0]),[0,0,-4]);
    close(position(solveDirectedConstraints([a,b],[constraint("Point on Z axis")]).objects[0]),[0,0,10]);
    const d=solveDirectedConstraints([a,b],[constraint("Fixed distance",{value:5}),constraint("Equal length")]);
    expect(d.objects[0].transform.scale.x*Number(a.params.width)).toBeCloseTo(4);
    expect(Math.hypot(d.objects[0].transform.position.x,d.objects[0].transform.position.y,d.objects[0].transform.position.z-4)).toBeCloseTo(5);
  });
  it("evaluates selected curve and surface parameters including a non-XY plane",()=>{
    const a=obj("sphere","a"),b=obj("constructed","b",2,3,4);
    b.params.constructionKind="curve-bezier";
    const d=solveDirectedConstraints([a,b],[constraint("Point on curve",{u:.3})]);
    const p=geometryConstructedCurveSource(b.params)!.getPoint(.3);
    close(position(d.objects[0]),[p.x+2,p.y+3,p.z+4]);
    const plane=obj("plane","b");
    plane.params.axis="yz";
    close(position(solveDirectedConstraints([a,plane],[constraint("Point on surface",{u:1,v:.5})]).objects[0]),[0,0,-1]);
    const sphere=obj("sphere","b");
    close(position(solveDirectedConstraints([a,sphere],[constraint("Point on surface",{u:0,v:.5})]).objects[0]),[1,0,0]);
  });
  it("reports checks, duplicates, conflicts, overlap, cycles and locked sources/targets",()=>{
    const a=obj("sphere","a"),b=obj("sphere","b",3);
    const defs=[constraint("Fixed distance",{value:5}),constraint("Fixed distance",{id:"copy",value:5})];
    let r=solveDirectedConstraints([a,b],defs);
    expect(r.rows.map(x=>x.state)).toEqual(["Satisfied","Redundant"]);
    expect(r.degrees[0].remaining).toBe(6);
    r=solveDirectedConstraints([a,b],[defs[0],{...defs[1],value:8}]);
    expect(r.rows.every(x=>x.state==="Conflicting")).toBe(true);
    expect(r.objects[0]).toBe(a);
    r=solveDirectedConstraints([a,b],[defs[0],constraint("Coincident")]);
    expect(r.rows.every(x=>x.state==="Blocked")).toBe(true);
    r=solveDirectedConstraints([a,b],[constraint("Coincident"),constraint("Coincident",{id:"cycle",target:"b",source:"a"})]);
    expect(r.rows.every(x=>x.state==="Blocked")).toBe(true);
    r=solveDirectedConstraints([a,b],[{...defs[0],mode:"check"}]);
    expect(r.rows[0]).toMatchObject({state:"Unsatisfied",residual:2});
    expect(r.objects[0]).toBe(a);
    expect(solveDirectedConstraints([a,b],defs,new Set(["a"])).rows[0].state).toBe("Blocked");
    expect(solveDirectedConstraints([a,b],defs,new Set(["b"])).rows[0].state).toBe("Satisfied");
    expect(solveDirectedConstraints([a],defs).rows[0].state).toBe("Unavailable");
  });
  it("round trips source definitions and removes the extension when empty",()=>{
    const a=obj("sphere","a"),b=obj("sphere","b",3);
    const defs=[constraint("Fixed distance",{value:5})];
    const doc=geometryDocumentFromSceneDocument({id:"test",title:"Constraints",createdAt:0,updatedAt:0,objects:[a,b],
      extensions:{[CONSTRAINTS]:JSON.parse(JSON.stringify(defs))}});
    const fresh=createGeometryDocument({source:geometrySourceFromEditor(doc,doc),display:doc.display});
    const json=JSON.parse(JSON.stringify(fresh));
    const restored=restoreConstraints(json.source.extensions[CONSTRAINTS]);
    expect(restored).toEqual(defs);
    const result=solveDirectedConstraints(geometryEditorSeed(json).objects,restored);
    expect(result.rows[0].state).toBe("Satisfied");
    expect(geometrySourceFromEditor(fresh,createGeometryDocument({source:{...fresh.source,extensions:{}}})).extensions[CONSTRAINTS]).toBeUndefined();
    expect(restoreConstraints([null,{},defs[0],defs[0],{...defs[0],id:"invalid",value:-1}])).toEqual(defs);
  });
});
