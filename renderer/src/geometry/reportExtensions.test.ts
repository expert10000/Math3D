import {describe,it,expect} from "vitest";
import {BoxGeometry} from "three";
import {createGeometryObject} from "./proceduralObjects";
import {analyzeExactSurface} from "./exactSurfaceAnalysis";
import {geometryReportObjectSurface} from "./reportSurfaceSource";
import {computeGeometryReportJob,DEFAULT_REPORT_OPTIONS} from "./reportComputation";
import {compareGeometryReports} from "./reportComparison";
import type {GeometryReportEvidence} from "./geometryReport";

const boxMesh=()=>{const geometry=new BoxGeometry(1,1,1,4,4,4);return {positions:new Float32Array(geometry.getAttribute("position").array),indices:new Uint32Array(geometry.index!.array)};};
describe("Geometry report source and comparison",()=>{
  it("uses radius and world scale for exact sphere curvature and positions",()=>{
    const object=createGeometryObject("sphere","sphere");object.params.radius=2;
    object.transform.scale={x:3,y:3,z:3};object.transform.position={x:4,y:5,z:6};
    const definition=geometryReportObjectSurface(object)!;
    const result=analyzeExactSurface({definition,u:0,v:Math.PI/2,uCount:5,vCount:5,normalCurvatureAngle:0,tolerance:1e-9});
    expect(result.point.gaussianCurvature).toBeCloseTo(1/36,8);
    expect(result.point.principalCurvatures.k1).toBeCloseTo(1/6,8);
    expect(result.point.position).toEqual([10,5,6]);
    object.transform.rotation.z=90;
    const rotated=geometryReportObjectSurface(object)!.evaluate(0,Math.PI/2);
    expect(rotated[0]).toBeCloseTo(4,8);expect(rotated[1]).toBeCloseTo(11,8);
  });
  it("uses torus radii and cylinder side-wall dimensions",()=>{
    const torus=createGeometryObject("torus","ring");torus.params.radius=3;torus.params.tube=.5;
    const ring=analyzeExactSurface({definition:geometryReportObjectSurface(torus)!,u:0,v:0,uCount:5,vCount:5,normalCurvatureAngle:0,tolerance:1e-9});
    expect(ring.point.gaussianCurvature).toBeCloseTo(1/(.5*3.5),8);
    const cylinder=createGeometryObject("cylinder","cylinder");cylinder.params.radiusTop=2;cylinder.params.radiusBottom=2;cylinder.params.height=6;
    const definition=geometryReportObjectSurface(cylinder)!;
    expect(definition.domain.v.max).toBe(3);
    const side=analyzeExactSurface({definition,u:0,v:1,uCount:5,vCount:5,normalCurvatureAngle:0,tolerance:1e-9});
    expect(side.point.position).toEqual([2,1,0]);expect(side.point.gaussianCurvature).toBeCloseTo(0,8);
    expect(side.point.principalCurvatures.k1).toBeCloseTo(.5,8);
  });
  it("supports nonuniform world scale and excludes singular transforms and tapered cylinders",()=>{
    const sphere=createGeometryObject("sphere","ellipsoid");sphere.transform.scale={x:2,y:1,z:1};
    const definition=geometryReportObjectSurface(sphere)!;
    const result=analyzeExactSurface({definition,u:0,v:Math.PI/2,uCount:5,vCount:5,normalCurvatureAngle:0,tolerance:1e-9});
    expect(result.point.gaussianCurvature).toBeCloseTo(4,8);
    sphere.transform.scale.x=0;expect(geometryReportObjectSurface(sphere)).toBeNull();
    const cylinder=createGeometryObject("cylinder","cone");cylinder.params.radiusTop=.5;
    expect(geometryReportObjectSurface(cylinder)).toBeNull();
  });
  it("computes area for the actual mesh and labels discrete curvature fallback",()=>{
    const object=createGeometryObject("box","box");
    object.params.width=object.params.height=object.params.depth=1;
    const input={id:"job",sourceId:"box",sourceName:"Box",sourceRevision:2,object,mesh:boxMesh(),options:DEFAULT_REPORT_OPTIONS};
    const result=computeGeometryReportJob({...input,section:"measurements"});
    expect(result.payload?.outputs.find(output=>output.id==="area")).toMatchObject({value:6});
    const curvature=computeGeometryReportJob({...input,section:"surfaces"});
    expect(curvature.payload?.request.parameters.reportBasis).toBe("object");
    expect(curvature.payload?.provenance.algorithm).toBe("box-planar-face-interiors-v1");
    expect(curvature.payload?.evidenceField?.coverage.valid).toBeGreaterThan(0);
    expect(curvature.payload?.outputs.find(output=>output.id==="K")).toMatchObject({value:0});
    const discrete=computeGeometryReportJob({...input,section:"surfaces",options:{...DEFAULT_REPORT_OPTIONS,basis:"mesh"}});
    expect(discrete.payload?.provenance.algorithm).toContain("mesh-angle-defect");
    expect(discrete.payload?.outputs.find(output=>output.id==="K")).toMatchObject({value:0});
    expect(()=>computeGeometryReportJob({...input,section:"intrinsic"})).toThrow("no supported analytic chart");
  });
  it("reports invalid meshes as failures without fabricated quantities",()=>{
    expect(()=>computeGeometryReportJob({id:"empty",sourceId:"empty",sourceName:"Empty",sourceRevision:0,object:null,
      mesh:{positions:new Float32Array(),indices:new Uint32Array()},options:DEFAULT_REPORT_OPTIONS,section:"measurements"})).toThrow();
  });
  it("compares only compatible scalar evidence and detects changed dependencies and sources",()=>{
    const input={id:"job",sourceId:"box",sourceName:"Box",sourceRevision:0,object:createGeometryObject("box","box"),mesh:boxMesh(),options:DEFAULT_REPORT_OPTIONS,section:"measurements" as const};
    const result=computeGeometryReportJob(input);
    const record={id:"a",featureId:"geometry.basic-metrics",kind:"basic-metrics",label:"Area",sourceId:"box",sourceLabel:"Box",sourceRevision:0,
      currentRevision:0,status:"current",reason:"",method:"mesh",backend:"mesh",basis:"object",parameterKey:"{}",selection:null,updatedAt:1,
      outputs:result.payload!.outputs,warnings:[],omittedValues:false};
    const before={schema:"math3d.geometry-report/v1",createdAt:"",scope:{selectedObjectId:"box",selectedObjectName:"Box",selectedRevision:0,sceneObjectCount:1},
      sources:[{id:"box",label:"Box",revision:0,status:"current",currentResults:1,affectedResults:0,area:6,volume:1}],assessment:"",features:[],results:[record],lineage:[],lineageGroups:[],selectedEdge:null} as GeometryReportEvidence;
    const after=structuredClone(before);after.sources[0].revision=1;after.results[0].sourceRevision=1;
    const area=after.results[0].outputs.find(output=>output.id==="area");if(area?.kind==="scalar")area.value=24;
    after.lineage.push({id:"mesh",label:"Mesh",lane:"mesh",kind:"mesh",status:"stale",sourceId:"box",sourceRevision:0,currentRevision:1,reason:"Source changed"});
    const comparison=compareGeometryReports(before,after);
    expect(comparison.scalars.find(row=>row.quantity==="Area")).toMatchObject({delta:18,percent:300});
    expect(comparison.sources).toHaveLength(1);expect(comparison.dependencies[0].change).toBe("added");
    after.results[0].basis="preset";
    expect(compareGeometryReports(before,after).scalars.every(row=>row.delta===null)).toBe(true);
  });
});
