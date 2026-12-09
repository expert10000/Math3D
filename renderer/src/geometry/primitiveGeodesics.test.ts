import { describe, expect, it } from "vitest";
import { SphereGeometry, Vector3 } from "three";
import { createGeometryObject } from "./proceduralObjects";
import { geometryObjectWorldMatrix } from "./constructionAnalysisSource";
import { geometryReportObjectSurface } from "./reportSurfaceSource";
import { getGeometryExactSurfacePreset, type GeometryAnalyticSurfaceDefinition } from "./exactSurfaceAnalysis";
import { analyzeIntrinsicGeometry, type IntrinsicGeometryResult } from "./intrinsicGeometry";
import { intrinsicPrimitiveModel } from "./primitiveGeodesics";
import { computeGeometryReportJob, DEFAULT_REPORT_OPTIONS } from "./reportComputation";
import { createGeometryAnalysisSnapshot } from "./analysisBridge";
import { createGeometryAnalysisRequest, executeGeometryAnalysisRequest } from "./analysisPipeline";
import { createGeometryAnalysisRegistry, createGeometryAnalysisResultStore, upsertGeometryAnalysisResult } from "./analysisInfrastructure";

const seam={start:{u:.1,v:Math.PI/2},destination:{u:2*Math.PI-.1,v:Math.PI/2}};
const distance=(a:readonly number[],b:readonly number[])=>Math.hypot(...a.map((value,i)=>value-b[i]));
const checkPoints=(result:IntrinsicGeometryResult,definition:GeometryAnalyticSurfaceDefinition)=>{
  const path=result.paths.find(path=>path.id===result.preferredPathId)!;
  expect(path.complete).toBe(true);
  expect(distance(path.points[0],result.start.surfacePoint)).toBeLessThan(1e-10);
  expect(distance(path.points.at(-1)!,result.destination.surfacePoint)).toBeLessThan(1e-10);
  path.parameters.forEach((p,i)=>expect(distance(path.points[i],definition.evaluate(p.u,p.v))).toBeLessThan(1e-9));
};

describe("Native primitive intrinsic geodesics",()=>{
  it("solves a translated, rotated and reflected uniformly scaled sphere across its seam",()=>{
    const object=createGeometryObject("sphere","world-sphere");object.params.radius=2;
    object.transform={position:{x:7,y:-4,z:9},rotation:{x:25,y:40,z:12},scale:{x:3,y:-3,z:3}};
    const definition=geometryReportObjectSurface(object,9)!;
    const result=analyzeIntrinsicGeometry({definition,...seam});
    expect(result.engine).toMatchObject({exact:true,algorithm:"sphere-native-geodesic-v2"});
    expect(result.sourceRevision).toBe(9);
    expect(result.definition.intrinsicPrimitive).toEqual({kind:"sphere",radius:6});
    expect(result.curveArcLength).toBeCloseTo(1.2,10);
    expect(result.surfaceArea).toBeCloseTo(144*Math.PI,9);
    expect(result.enclosedVolume).toBeCloseTo(288*Math.PI,9);
    checkPoints(result,definition);
    for(const p of result.paths[0].points) expect(distance(p,[7,-4,9])).toBeCloseTo(6,10);
    for(const contour of result.overlays.distanceContours) for(const p of contour.points){
      const a=p.map((value,i)=>(value-[7,-4,9][i])/6),b=result.start.surfacePoint.map((value,i)=>(value-[7,-4,9][i])/6);
      expect(6*Math.acos(Math.max(-1,Math.min(1,a.reduce((sum,value,i)=>sum+value*b[i],0))))).toBeCloseTo(contour.distance,8);
    }
    const chordLength=result.paths[0].points.slice(1).reduce((sum,p,i)=>sum+distance(p,result.paths[0].points[i]),0);
    expect(Math.abs(chordLength-result.curveArcLength!)).toBeLessThan(1e-6);
    expect(()=>structuredClone({...result,definition:result.definition})).not.toThrow();
  });

  it.each(["xy","xz","yz"])("uses the actual metric and finite rectangle of a transformed %s plane",axis=>{
    const object=createGeometryObject("plane","plane");object.params.width=6;object.params.height=4;object.params.axis=axis;
    object.transform={position:{x:13,y:7,z:-9},rotation:{x:18,y:45,z:31},scale:{x:2,y:3,z:-4}};
    const definition=geometryReportObjectSurface(object)!;
    const result=analyzeIntrinsicGeometry({definition,start:{u:-2,v:-1},destination:{u:2,v:1}});
    const lengths=axis==="xy"?[2,3]:axis==="xz"?[2,4]:[4,3];
    expect(result.curveArcLength).toBeCloseTo(Math.hypot(4*lengths[0],2*lengths[1]),10);
    expect(result.surfaceArea).toBeCloseTo(24*lengths[0]*lengths[1],9);
    expect(result.enclosedVolume).toBeNull();checkPoints(result,definition);
    const path=result.paths[0];path.points.forEach((p,i)=>{
      const t=i/(path.points.length-1);
      expect(distance(p,path.points[0].map((value,a)=>value+(path.points.at(-1)![a]-value)*t))).toBeLessThan(1e-10);
    });
  });

  it("unwraps a circular cylinder using world radius and independently scaled height",()=>{
    const object=createGeometryObject("cylinder","wall");object.params.radiusTop=object.params.radiusBottom=2;object.params.height=6;
    object.transform={position:{x:6,y:-8,z:12},rotation:{x:37,y:-12,z:73},scale:{x:3,y:4,z:-3}};
    const definition=geometryReportObjectSurface(object)!;
    const result=analyzeIntrinsicGeometry({definition,start:{u:.1,v:-1},destination:{u:2*Math.PI-.1,v:1}});
    expect(result.engine.exact).toBe(true);
    expect(result.curveArcLength).toBeCloseTo(Math.hypot(6*.2,4*2),10);
    expect(result.surfaceArea).toBeCloseTo(288*Math.PI,9);
    expect(result.enclosedVolume).toBeNull();expect(result.paths).toHaveLength(3);checkPoints(result,definition);
    const inverse=geometryObjectWorldMatrix(object).invert();
    for(const p of result.paths[0].points){const local=new Vector3(...p).applyMatrix4(inverse);expect(Math.hypot(local.x,local.z)).toBeCloseTo(2,10);expect(Math.abs(local.y)).toBeLessThanOrEqual(1+1e-10);}
  });

  it("keeps equal shortest cylinder windings explicit",()=>{
    const result=analyzeIntrinsicGeometry({definition:getGeometryExactSurfacePreset("cylinder"),start:{u:0,v:0},destination:{u:Math.PI,v:0}});
    expect(result.curveArcLength).toBeCloseTo(Math.PI,10);
    expect(result.paths.filter(p=>p.nonUnique)).toHaveLength(2);
    expect(result.warnings.join(" ")).toContain("equal shortest length");
  });

  it("does not classify distinct tiny-cylinder windings as tied",()=>{
    const object=createGeometryObject("cylinder","tiny");object.params.radiusTop=object.params.radiusBottom=1e-20;
    const result=analyzeIntrinsicGeometry({definition:geometryReportObjectSurface(object)!,start:{u:0,v:0},destination:{u:0,v:0}});
    expect(result.curveArcLength).toBe(0);expect(result.paths.some(path=>path.nonUnique)).toBe(false);
  });

  it("certifies antipodal distance while explaining that the displayed path is not unique",()=>{
    const object=createGeometryObject("sphere","s");object.params.radius=3;object.transform.position={x:4,y:5,z:6};
    const definition=geometryReportObjectSurface(object)!;
    const result=analyzeIntrinsicGeometry({definition,start:{u:0,v:Math.PI/2},destination:{u:Math.PI,v:Math.PI/2}});
    expect(result.curveArcLength).toBeCloseTo(3*Math.PI,10);
    expect(result.paths[0]).toMatchObject({complete:true,nonUnique:true});
    expect(result.warnings.join(" ")).toContain("infinitely many");checkPoints(result,definition);
    for(const p of result.paths[0].points) expect(distance(p,[4,5,6])).toBeCloseTo(3,10);
  });

  it("handles poles, coincident points and nearly coincident or antipodal endpoints",()=>{
    const definition=getGeometryExactSurfacePreset("sphere");
    const polar=analyzeIntrinsicGeometry({definition,start:{u:1.8,v:0},destination:{u:.7,v:Math.PI}});
    expect(polar.curveArcLength).toBeCloseTo(Math.PI,10);checkPoints(polar,definition);
    const same=analyzeIntrinsicGeometry({definition,start:{u:.4,v:.7},destination:{u:.4,v:.7}});
    expect(same.curveArcLength).toBe(0);expect(same.overlays.distanceContours).toEqual([]);checkPoints(same,definition);
    for(const delta of [1e-10,Math.PI-1e-10]){
      const result=analyzeIntrinsicGeometry({definition,start:{u:0,v:Math.PI/2},destination:{u:delta,v:Math.PI/2},tolerance:1e-12});
      expect(Math.abs(result.curveArcLength!-delta)).toBeLessThan(1e-14);checkPoints(result,definition);
    }
  });

  it("qualifies by native capability rather than a mutable display ID",()=>{
    const sphere=getGeometryExactSurfacePreset("sphere");
    expect(analyzeIntrinsicGeometry({definition:{...sphere,id:"renamed"},...seam}).curveArcLength).toBeCloseTo(.2,10);
    const unknown=analyzeIntrinsicGeometry({definition:{...sphere,id:"sphere",intrinsicPrimitive:undefined},...seam});
    expect(unknown.engine.exact).toBe(false);expect(unknown.curveArcLength).toBeNull();expect(unknown.enclosedVolume).toBeNull();
  });

  it("withholds certification for ellipsoids, elliptic cylinders and trimmed or incomplete charts",()=>{
    for(const type of ["sphere","cylinder"] as const){
      const object=createGeometryObject(type,type);object.transform.scale.x=2;
      const definition=geometryReportObjectSurface(object)!;
      const result=analyzeIntrinsicGeometry({definition,...seam});
      expect(result.engine.exact).toBe(false);expect(result.curveArcLength).toBeNull();expect(result.enclosedVolume).toBeNull();
    }
    const sphere=getGeometryExactSurfacePreset("sphere");
    for(const definition of [
      {...sphere,trims:[{id:"cut",description:"trimmed cap"}]},
      {...sphere,domain:{...sphere.domain,u:{...sphere.domain.u,max:Math.PI,periodic:false}}},
      {...sphere,intrinsicPrimitive:{kind:"sphere" as const,radius:Infinity}},
    ]){expect(intrinsicPrimitiveModel(definition)).toBeNull();expect(analyzeIntrinsicGeometry({definition,...seam}).curveArcLength).toBeNull();}
  });

  it("rejects malformed source transforms and endpoint coordinates",()=>{
    const object=createGeometryObject("sphere","bad");object.transform.rotation.x=NaN;expect(geometryReportObjectSurface(object)).toBeNull();
    object.transform.rotation.x=0;object.transform.scale.x=0;expect(geometryReportObjectSurface(object)).toBeNull();
    expect(()=>analyzeIntrinsicGeometry({definition:getGeometryExactSurfacePreset("sphere"),...seam,start:{u:Infinity,v:0}})).toThrow("finite u/v");
  });

  it("publishes actual spherical distance contours, not tangent-plane approximations",()=>{
    const definition=getGeometryExactSurfacePreset("sphere");
    const result=analyzeIntrinsicGeometry({definition,start:{u:.3,v:.8},destination:{u:2.1,v:1.6}});
    expect(result.overlays.distanceContours).toHaveLength(3);
    for(const contour of result.overlays.distanceContours) for(const p of contour.points){
      const dot=p.reduce((sum,value,i)=>sum+value*result.start.surfacePoint[i],0);
      expect(Math.acos(Math.max(-1,Math.min(1,dot)))).toBeCloseTo(contour.distance,10);
    }
  });

  it("withholds finite-plane contours that would be clamped against the boundary",()=>{
    const result=analyzeIntrinsicGeometry({definition:getGeometryExactSurfacePreset("plane"),start:{u:1.9,v:0},destination:{u:-1.9,v:0}});
    expect(result.overlays.distanceContours).toEqual([]);
    expect(result.warnings.join(" ")).toContain("chart boundaries");
  });

  it("publishes exact object-chart quantities through the worker job and bypasses an older intrinsic cache",()=>{
    const object=createGeometryObject("sphere","report-sphere");object.params.radius=2;object.transform.scale={x:3,y:3,z:3};
    const geometry=new SphereGeometry(2,16,12);geometry.applyMatrix4(geometryObjectWorldMatrix(object));
    const mesh={positions:Float32Array.from(geometry.getAttribute("position").array),indices:Uint32Array.from(geometry.index!.array)};
    const result=computeGeometryReportJob({id:"job",sourceId:object.id,sourceName:object.name,sourceRevision:4,object,mesh,section:"intrinsic",options:DEFAULT_REPORT_OPTIONS});
    expect(result.payload!.provenance.algorithm).toBe("sphere-native-geodesic-v2");
    expect(result.payload!.outputs.find(p=>p.id==="volume")).toMatchObject({value:288*Math.PI});
    expect(result.payload!.request.parameters.intrinsicSolverVersion).toBe(2);
    const snapshot=createGeometryAnalysisSnapshot({mesh,sourceObjectId:object.id,sourceObjectName:object.name,snapshotSequence:1});
    const request=createGeometryAnalysisRequest({id:"new",kind:"intrinsic-geometry",snapshot,sourceRevision:4,domain:"surface",requestedOutputs:["scalar"]});
    const registry=createGeometryAnalysisRegistry(),context={intrinsicGeometry:{definition:geometryReportObjectSurface(object,4)!,...seam}};
    const fresh=executeGeometryAnalysisRequest({request,snapshot,registry,context,store:createGeometryAnalysisResultStore()});
    const parameters={...fresh.result.parameters};delete parameters.intrinsicSolverVersion;
    const legacy=upsertGeometryAnalysisResult(createGeometryAnalysisResultStore(),{identity:fresh.result.identity,kind:"intrinsic-geometry",state:"ready",parameters,payload:fresh.result.payload});
    expect(executeGeometryAnalysisRequest({request,snapshot,registry,context,store:legacy}).cacheHit).toBe(false);
    geometry.dispose();
  });
});
