import { describe, expect, it } from "vitest";
import { createGeometryDocument, geometryDocumentFromSceneDocument } from "@math3d/core";
import { createGeometryObject, type GeometryObject } from "./proceduralObjects";
import { createConstraintAnchor, localConstraintMeshes, resolveAnchor, vector } from "./constraintAnchors";
import { CONSTRAINTS, restoreConstraints, type DirectedConstraint, type ConstraintKind } from "./directedConstraints";
import { CONSTRAINT_PARAMETERS, restoreConstraintParameters } from "./constraintExpressions";
import { numericalJacobian, numericalRank } from "./constraintNumerics";
import { solveGeometryConstraints } from "./constraintSystem";
import { geometrySourceFromEditor, geometryEditorSeed } from "../projects/nativeGeometryRestore";
import type { Dimension } from "./liveDimensions";

const object=(type:GeometryObject["type"],id:string,x=0,y=0,z=0)=>{
  const o=createGeometryObject(type,id);o.transform.position={x,y,z};return o;
};
const c=(kind:ConstraintKind,extra:Partial<DirectedConstraint>={}):DirectedConstraint=>({
  id:kind,kind,target:"a",source:"b",enabled:true,mode:"solve",...extra,
});
const p=(o:GeometryObject)=>vector(o.transform.position);
describe("GEO-C02–C08 coupled geometry constraints",()=>{
  it("solves two independent origin distances on the same target, preserving both fixed references",()=>{
    const a=object("sphere","a",2,3,1),b=object("sphere","b"),d=object("sphere","d",6);
    const defs=[c("Fixed distance",{value:5}),c("Fixed distance",{id:"other",source:"d",value:5})];
    const r=solveGeometryConstraints([a,b,d],defs);
    expect(r.rows.map(x=>x.state)).toEqual(["Satisfied","Satisfied"]);
    expect(Math.abs(p(r.objects[0]).distanceTo(p(b))-5)).toBeLessThanOrEqual(1e-6);
    expect(Math.abs(p(r.objects[0]).distanceTo(p(d))-5)).toBeLessThanOrEqual(1e-6);
    expect(r.objects.slice(1)).toEqual([b,d]);
    expect(r.components[0]).toMatchObject({rank:2,remaining:5,converged:true});
    expect(r.degrees[0].remaining).toBe(5);
    expect(solveGeometryConstraints(r.objects,defs).objects[0]).toBe(r.objects[0]);
  });
  it("solves a fully constrained frame and identifies dependent equations",()=>{
    const a=object("sphere","a",2,3,1),b=object("sphere","b");
    a.transform.rotation.z=35;
    const defs=[c("Coincident"),c("Match orientation"),c("Fixed radius",{value:2}),c("Coincident",{id:"duplicate"})];
    const r=solveGeometryConstraints([a,b],defs);
    expect(r.rows.map(x=>x.state)).toEqual(["Satisfied","Satisfied","Satisfied","Redundant"]);
    expect(r.components[0]).toMatchObject({rank:7,remaining:0,converged:true});
    expect(r.degrees[0].remaining).toBe(0);
    expect(Math.abs(r.objects[0].transform.scale.x-2)).toBeLessThanOrEqual(1e-6);
  });
  it("solves a vertex against a picked face and invalidates references after remeshing",()=>{
    const a=object("box","a",2,3,4),b=object("plane","b");
    const mesh=localConstraintMeshes([a,b]);
    const targetAnchor=createConstraintAnchor(a,"vertex",[0],mesh(a.id));
    const sourceAnchor=createConstraintAnchor(b,"face",[0],mesh(b.id));
    const defs=[c("Point on plane",{targetAnchor,sourceAnchor})];
    const r=solveGeometryConstraints([a,b],defs);
    expect(r.rows[0].state).toBe("Satisfied");
    expect(r.components[0].rank).toBe(1);
    const point=resolveAnchor(r.objects[0],targetAnchor,mesh).point;
    const plane=resolveAnchor(b,sourceAnchor,mesh);
    expect(point.sub(plane.point).dot(plane.normal)).toBeCloseTo(0,6);
    expect(r.markers[0].lines.length).toBeGreaterThan(1);
    const stale={...sourceAnchor,topology:"stale"};
    expect(solveGeometryConstraints([a,b],[c("Point on plane",{targetAnchor,sourceAnchor:stale})]).rows[0]).toMatchObject({state:"Unavailable",message:expect.stringMatching(/topology/)});
  });
  it("solves picked edge parallelism and length in world space",()=>{
    const a=object("box","a"),b=object("box","b",3);
    b.transform.scale={x:2,y:2,z:2};a.transform.rotation.z=32;
    const mesh=localConstraintMeshes([a,b]);
    const targetAnchor=createConstraintAnchor(a,"edge",[0,1],mesh(a.id));
    const sourceAnchor=createConstraintAnchor(b,"edge",[0,1],mesh(b.id));
    const r=solveGeometryConstraints([a,b],[c("Parallel",{targetAnchor,sourceAnchor}),c("Equal length",{targetAnchor,sourceAnchor})]);
    expect(r.rows.map(x=>x.state)).toEqual(["Satisfied","Satisfied"]);
    expect(r.components[0].rank).toBe(3);
    expect(Math.abs(r.objects[0].transform.scale.x-2)).toBeLessThanOrEqual(1e-6);
  });
  it("handles movable targets in a connected component and locked references",()=>{
    const a=object("sphere","a",2),b=object("sphere","b",5),d=object("sphere","d",9);
    const r=solveGeometryConstraints([a,b,d],[c("Coincident"),c("Coincident",{id:"bd",target:"b",source:"d"})],new Set(["b"]));
    expect(r.objects[0]).toBe(a);
    expect(r.objects[1]).toBe(b);
    expect(r.rows.every(x=>x.state==="Unsatisfied")).toBe(true);
    const solved=solveGeometryConstraints([a,b,d],[c("Coincident"),c("Coincident",{id:"bd",target:"b",source:"d"})]);
    expect(solved.components[0]).toMatchObject({variables:14,rank:6,remaining:8,converged:true});
    expect(p(solved.objects[0]).distanceTo(p(d))).toBeLessThan(1e-6);
    expect(p(solved.objects[1]).distanceTo(p(d))).toBeLessThan(1e-6);
  });
  it("distinguishes explicit conflicts from nonconvergence and rolls back a whole component",()=>{
    const a=object("sphere","a",2,1),b=object("sphere","b"),d=object("sphere","d",10);
    const conflict=solveGeometryConstraints([a,b],[c("Fixed radius",{value:3}),c("Fixed radius",{id:"different",value:4})]);
    expect(conflict.rows.map(x=>x.state)).toEqual(["Conflicting","Conflicting"]);
    expect(conflict.objects[0]).toBe(a);
    const impossible=solveGeometryConstraints([a,b,d],[c("Fixed distance",{value:1}),c("Fixed distance",{id:"other",source:"d",value:1})]);
    expect(impossible.rows.every(x=>x.state==="Unsatisfied")).toBe(true);
    expect(impossible.objects[0]).toBe(a);
    expect(impossible.degrees[0].remaining).toBeNull();
  });
  it("resolves native parameter expressions and independent live measurements",()=>{
    const a=object("sphere","a",2),b=object("sphere","b"),d=object("sphere","d",5);
    const params=[{name:"half",expression:"2"},{name:"r",expression:"2*half"}];
    const dimensions:Dimension[]=[{id:"dist",tool:"Point distance",refs:[{id:"b",indices:[]},{id:"d",indices:[]}]}];
    const defs=[c("Fixed radius",{valueExpression:"r"}),c("Fixed distance",{valueExpression:"dist"})];
    const r=solveGeometryConstraints([a,b,d],defs,new Set(),new Set(),params,dimensions);
    expect(r.parameters.map(x=>x.value)).toEqual([2,4]);
    expect(r.rows.map(x=>x.evaluatedValue)).toEqual([4,5]);
    expect(r.rows.every(x=>x.state==="Satisfied")).toBe(true);
    expect(r.objects[0].transform.scale.x).toBeCloseTo(4,6);
    d.transform.position.x=7;
    const next=solveGeometryConstraints(r.objects,defs,new Set(),new Set(),params,dimensions);
    expect(p(next.objects[0]).length()).toBeCloseTo(7,6);
    const drive=solveGeometryConstraints([a,b], [c("Fixed radius",{mode:"drive",valueExpression:"r"})],new Set(),new Set(),params);
    expect(drive.rows[0].state).toBe("Satisfied");
    expect(drive.objects[0].transform.scale.x).toBeCloseTo(4,6);
  });
  it("rejects parameter cycles and measurement feedback without writing transforms",()=>{
    const a=object("sphere","a",2),b=object("sphere","b");
    const defs=[c("Fixed radius",{valueExpression:"r"})];
    let r=solveGeometryConstraints([a,b],defs,new Set(),new Set(),[{name:"r",expression:"s"},{name:"s",expression:"r"}]);
    expect(r.rows[0].state).toBe("Unavailable");
    expect(r.parameters.every(x=>!!x.error)).toBe(true);expect(r.objects[0]).toBe(a);
    r=solveGeometryConstraints([a,b],defs,new Set(),new Set(),[{name:"r",expression:"dist"}],
      [{id:"dist",tool:"Point distance",refs:[{id:"a",indices:[]},{id:"b",indices:[]}]}]);
    expect(r.parameters[0].error).toMatch(/feedback/);
    expect(r.objects[0]).toBe(a);
  });
  it("honours check-only, disabled and hidden markers; persists new definitions and parameters",()=>{
    const a=object("box","a",2),b=object("box","b");
    const mesh=localConstraintMeshes([a,b]);
    const anchor=createConstraintAnchor(a,"vertex",[0],mesh(a.id));
    const defs=[c("Fixed distance",{mode:"check",targetAnchor:anchor,valueExpression:"r",showMarker:false}),c("Coincident",{id:"disabled",enabled:false})];
    const params=[{name:"r",expression:"3"}];
    const doc=geometryDocumentFromSceneDocument({id:"test",title:"Constraints",createdAt:0,updatedAt:0,objects:[a,b],
      extensions:{[CONSTRAINTS]:JSON.parse(JSON.stringify(defs)),[CONSTRAINT_PARAMETERS]:JSON.parse(JSON.stringify(params))}});
    const fresh=createGeometryDocument({source:geometrySourceFromEditor(doc,doc),display:doc.display});
    const saved=JSON.parse(JSON.stringify(fresh));
    expect(restoreConstraints(saved.source.extensions[CONSTRAINTS])).toEqual(defs);
    expect(restoreConstraintParameters(saved.source.extensions[CONSTRAINT_PARAMETERS])).toEqual(params);
    const r=solveGeometryConstraints(geometryEditorSeed(saved).objects,defs,new Set(),new Set(),params);
    expect(r.markers).toHaveLength(0);
    expect(r.rows[1].state).toBe("Disabled");
    expect(r.rows[0].evaluatedValue).toBe(3);
    const cleared=geometrySourceFromEditor(fresh,createGeometryDocument({source:{...fresh.source,extensions:{}}}));
    expect(cleared.extensions[CONSTRAINTS]).toBeUndefined();expect(cleared.extensions[CONSTRAINT_PARAMETERS]).toBeUndefined();
  });
  it("solves a singular-start distance and a sphere tangent to a plane with parametric radius",()=>{
    const a=object("sphere","a"),b=object("sphere","b");
    const distance=solveGeometryConstraints([a,b],[c("Fixed distance",{value:3})]);
    expect(distance.rows[0].state).toBe("Satisfied");
    expect(Math.abs(p(distance.objects[0]).length()-3)).toBeLessThanOrEqual(1e-6);
    const plane=object("plane","b",0,0,1);
    const r=solveGeometryConstraints([a,plane],[c("Tangent"),c("Fixed radius",{value:2})]);
    expect(r.rows.every(x=>x.state==="Satisfied")).toBe(true);
    expect(Math.abs(r.objects[0].transform.position.z-3)).toBeLessThanOrEqual(1e-6);
    expect(r.components[0].rank).toBe(2);
  });
  it("blocks downstream directed dependencies on an unresolved expression",()=>{
    const a=object("sphere","a",2),b=object("sphere","b",4);
    const r=solveGeometryConstraints([a,b],[c("Fixed radius",{mode:"drive",valueExpression:"unknown"}),
      c("Coincident",{id:"follower",mode:"drive",target:"b",source:"a"})]);
    expect(r.rows.map(x=>x.state)).toEqual(["Unavailable","Blocked"]);
    expect(r.objects).toEqual([a,b]);
    expect(r.degrees.map(d=>d.remaining)).toEqual([null,null]);
  });
  it("reports numerical Jacobian rank for independent and dependent equations",()=>{
    const j=numericalJacobian(([x,y])=>[x*x+y,x-y,2*x-2*y],[2,1]);
    expect(j[0][0]).toBeCloseTo(4,7);
    expect(numericalRank(j)).toBe(2);
    expect(numericalRank(j.slice(1))).toBe(1);
  });
});
