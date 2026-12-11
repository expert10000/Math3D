import {mergeDistanceTarget,retainDistanceBands} from "./distanceSourceSession";
import {TorusGeometry} from "three";
import {createGeometryObject} from "./proceduralObjects";
import {afterEach,beforeEach,describe,it,expect,vi} from "vitest";
import {DEFAULT_REPORT_OPTIONS,type ReportComputeInput} from "./reportComputation";
import {DEFAULT_SURFACE_COLOR} from "./surfaceColorTypes";
import {validColorField,serializeGeometryStudy,restoreGeometryStudy,DEFAULT_GEOMETRY_STUDY_SETTINGS} from "./geometryStudy";
import {DEFAULT_EVIDENCE_LAYER} from "./evidenceLayers";
import {createGeometryAnalysisResultStore} from "./analysisInfrastructure";
const input:ReportComputeInput={id:"one",sourceId:"sheet",sourceName:"Sheet",sourceRevision:1,object:null,
  mesh:{positions:Float32Array.from([0,0,0,1,0,0,1,1,0,0,1,0]),indices:Uint32Array.from([0,1,2,0,2,3])},section:"surfaces",options:DEFAULT_REPORT_OPTIONS,evidenceOnly:true,
  colorBy:{...DEFAULT_SURFACE_COLOR,mode:"distance",sourcePoint:[.1,.8,0],targetPoint:[.9,.2,0],contours:false}};
describe("Geometry continuous-path worker protocol",()=>{
  let scope:{onmessage:((event:{data:unknown})=>void)|null;postMessage:ReturnType<typeof vi.fn>};
  let builds:ReturnType<typeof vi.spyOn>, contours:ReturnType<typeof vi.spyOn>;
  beforeEach(async()=>{
    vi.resetModules();scope={onmessage:null,postMessage:vi.fn()};vi.stubGlobal("self",scope);
    builds=vi.spyOn(await import("./surfaceDistanceBands"),"prepareSurfaceDistanceBands");
    contours=vi.spyOn(await import("./adaptiveSurfaceContours"),"traceSurfaceColorContours");
    await import("./reportComputationWorker");
  });
  afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
  it("publishes a preview then validates the native response without losing graph band qualification",()=>{
    scope.onmessage!({data:input});const task=scope.postMessage.mock.calls[0][0];
    expect(task.stage).toBe("continuous-path-request");expect(task.field.coloring.continuousPath.status).toBe("computing");
    scope.onmessage!({data:{type:"continuous-path-result",id:"old",response:{ok:false,error:"stale"}}});expect(scope.postMessage).toHaveBeenCalledTimes(1);
    const request=task.request,point=(loc:any)=>request.mesh.F[loc.face].reduce((sum:number[],id:number,i:number)=>sum.map((v,j)=>v+loc.bary[i]*request.mesh.V[id][j]),[0,0,0]);
    const a=point(request.sources[0]),b=point(request.target),length=Math.hypot(...a.map((v:number,i:number)=>v-b[i]));
    scope.onmessage!({data:{type:"continuous-path-result",id:input.id,response:{ok:true,method:"cgal-surface-shortest-path",sourceIndex:0,source:request.sources[0],target:request.target,polyline:[b,a],length}}});
    const field=scope.postMessage.mock.calls[1][0].field;expect(field.coloring.continuousPath.status).toBe("ready");expect(field.coloring.pathLength).toBeCloseTo(1,10);
    expect(field.method).toContain("graph-approximation");expect(validColorField(field)).toBe(true);
    const study=serializeGeometryStudy({schema:"math3d.geometry-study/v1",reports:[],options:DEFAULT_REPORT_OPTIONS,settings:DEFAULT_GEOMETRY_STUDY_SETTINGS,
      layer:{...DEFAULT_EVIDENCE_LAYER,quantity:"color",enabled:true,sourceId:field.sourceId,colorBy:field.coloring.config},field,results:createGeometryAnalysisResultStore(),revisions:{[field.sourceId]:1}});
    expect(restoreGeometryStudy(study)?.field?.coloring?.continuousPath?.status).toBe("ready");
    expect(restoreGeometryStudy(study)?.field?.coloring?.path).toEqual(field.coloring.path);
    field.coloring.continuousPath.status="invalid";expect(validColorField(field)).toBe(false);
  });
  it("honors graph-only choice and reports unavailable native support honestly",()=>{
    scope.onmessage!({data:{...input,colorBy:{...input.colorBy,distanceSolver:"edge-graph"}}});expect(scope.postMessage.mock.calls[0][0].stage).toBeUndefined();
    scope.onmessage!({data:input});scope.onmessage!({data:{type:"continuous-path-result",id:input.id,response:{ok:false,error:"helper missing"}}});
    const c=scope.postMessage.mock.calls[2][0].field.coloring;expect(c.continuousPath.status).toBe("unavailable");expect(c.continuousPath.message).toContain("sampled surface-graph preview");
  });
  it("builds and traces once for ten destinations and ignores superseded native replies",()=>{
    const config={...input.colorBy!,distanceSolver:"triangles" as const,keepDistanceSource:true,contours:true,targetPoint:null};
    scope.onmessage!({data:{...input,colorBy:config,reuseDistanceSource:true}});
    const initial=scope.postMessage.mock.lastCall![0];
    expect(initial.stage).toBe("distance-source");
    expect(initial.field.coloring.contours.length).toBeGreaterThan(0);
    expect(builds).toHaveBeenCalledTimes(1);expect(contours).toHaveBeenCalledTimes(1);
    const target=(i:number)=>({...config,targetPoint:[.5+i*.03,.5,0] as [number,number,number]});
    for(let i=0;i<10;i++){
      scope.onmessage!({data:{type:"distance-target",id:`target-${i}`,config:target(i)}});
      const preview=scope.postMessage.mock.lastCall![0];
      expect(preview).toMatchObject({stage:"distance-target",id:`target-${i}`,patch:{continuousPath:{status:"computing"}}});
      expect(preview).not.toHaveProperty("field");
      expect(preview.patch).not.toHaveProperty("contours");
      expect(preview.patch.path[0]).toEqual(initial.field.coloring.markers[0].point);
    }
    expect(builds).toHaveBeenCalledTimes(1);expect(contours).toHaveBeenCalledTimes(1);
    scope.onmessage!({data:{type:"continuous-path-result",id:"target-8",response:{ok:false,error:"obsolete"}}});
    expect(scope.postMessage).toHaveBeenCalledTimes(11);
    scope.onmessage!({data:{type:"continuous-path-result",id:"target-9",response:{ok:false,error:"helper missing"}}});
    const completed=scope.postMessage.mock.lastCall![0];
    expect(completed.patch.continuousPath.status).toBe("unavailable");
    const latest=mergeDistanceTarget(initial.field,completed.patch);
    expect(latest.coloring!.values).toBe(initial.field.coloring.values);
    expect(latest.coloring!.contours).toBe(initial.field.coloring.contours);
    const retained=retainDistanceBands(latest,target(0))!;
    expect(retained.coloring!.path).toEqual([]);expect(retained.coloring!.markers).toHaveLength(1);
    expect(retained.coloring!.contours).toBe(initial.field.coloring.contours);
    const changed={...target(0),distanceDetail:"fine" as const};
    expect(retainDistanceBands(latest,changed)).toBeNull();
    scope.onmessage!({data:{type:"distance-target",id:"changed",config:changed}});
    expect(scope.postMessage.mock.lastCall![0].error).toContain("prepared distance source changed");
    scope.onmessage!({data:{...input,id:"edited",sourceRevision:2,colorBy:{...changed,targetPoint:null},reuseDistanceSource:true}});
    expect(scope.postMessage.mock.lastCall![0].field.sourceRevision).toBe(2);
    expect(builds).toHaveBeenCalledTimes(2);expect(contours).toHaveBeenCalledTimes(2);
  });
  it("returns a smooth-source path directly without a native triangle request",()=>{
    const object=createGeometryObject("torus","torus");object.params={...object.params,radius:2,tube:.5,radialSegments:16,tubularSegments:32};
    const g=new TorusGeometry(2,.5,16,32),mesh={positions:Float32Array.from(g.getAttribute("position").array),indices:Uint32Array.from(g.index!.array)};g.dispose();
    scope.onmessage!({data:{...input,object,mesh,colorBy:{...input.colorBy,sourcePoint:[2.5,0,0],targetPoint:[2.5/Math.SQRT2,2.5/Math.SQRT2,0]}}});
    const result=scope.postMessage.mock.calls[0][0];expect(result.stage).toBeUndefined();expect(result.field.coloring.smoothPath.status).toBe("ready");expect(validColorField(result.field)).toBe(true);
  });
  it("rejects stale surface locations before dispatching native work",()=>{
    scope.onmessage!({data:{...input,colorBy:{...input.colorBy,sourcePoint:[0,0,1]}}});
    const result=scope.postMessage.mock.calls[0][0];expect(result.stage).toBeUndefined();expect(result.field.coloring.continuousPath.status).toBe("ineligible");expect(result.field.coloring.continuousPath.message).toContain("Pick it again");
  });
});
