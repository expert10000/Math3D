import { createGeometryAnalysisRegistry, createGeometryAnalysisResultStore, upsertGeometryAnalysisResult, invalidateObsoleteGeometryAnalysisResults } from "./analysisInfrastructure";
import { createGeometryAnalysisRequest, executeGeometryAnalysisRequest } from "./analysisPipeline";
import { createGeometryAnalysisSnapshot } from "./analysisBridge";
import { markGeometryAnalysisRecordStale, canGeometryResultDriveViewport, type GeometryAnalysisInspectorRecord } from "./analysisResultWorkflow";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GeometryTessellationSettingsPanel } from "../components/GeometryTessellationSettingsPanel";
import { computeGeometryAnalysisBasicMetrics } from "./analysisBridge";
import { computeGeometryReportJob, DEFAULT_REPORT_OPTIONS } from "./reportComputation";
import { buildGeometryReport } from "./geometryReport";
import { evaluateExactCurveFrame } from "./exactCurveAnalysis";
import { geometryConstructionCurve } from "./constructionAnalysisSource";
import { createGeometryObject, GEOMETRY_OBJECT_REGISTRY } from "./proceduralObjects";
import { analyzeIntrinsicGeometry } from "./intrinsicGeometry";
import { getGeometryExactSurfacePreset } from "./exactSurfaceAnalysis";
import { geometryReportObjectSurface } from "./reportSurfaceSource";
import { buildTraceMapForPromotion, inferPromotionElementMappings } from "./geometryMeshTraceMap";
import { createGeometryMeshRelation, mapGeometryMeshSelection, DEFAULT_GEOMETRY_TESSELLATION_PRESET } from "./geometryMeshRelations";
import { promoteGeometryToMesh } from "./meshPromotionContract";
import { buildGeometryRenderData } from "./render";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";

const triangle = (z=0): SurfaceMeshData => ({positions:new Float32Array([0,0,z,1,0,z,0,1,z]),indices:new Uint32Array([0,1,2])});
const tetra = (): SurfaceMeshData => ({positions:new Float32Array([0,0,0,1,0,0,0,1,0,0,0,1]),indices:new Uint32Array([0,2,1,0,1,3,0,3,2,1,2,3])});

describe("Geometry scientific correctness regressions", () => {
  it("invalidates old caches without deleting evidence and recomputes with current qualification", () => {
    const snapshot=createGeometryAnalysisSnapshot({mesh:triangle(5),sourceObjectId:"sheet",sourceObjectName:"Sheet",snapshotSequence:1});
    const request=createGeometryAnalysisRequest({id:"new",kind:"basic-metrics",snapshot,sourceRevision:0,domain:"object",requestedOutputs:["scalar"]});
    const registry=createGeometryAnalysisRegistry();
    const fresh=executeGeometryAnalysisRequest({request,snapshot,registry,store:createGeometryAnalysisResultStore()});
    const parameters={...fresh.result.parameters}; delete parameters.geometryImplementationVersion;
    const payload=structuredClone(fresh.result.payload!);payload.provenance.algorithm="triangulated-object-metrics-v1";
    payload.outputs.push({id:"volume",label:"Volume",kind:"scalar",value:20/3,unit:"scene-unit³"});
    const legacy=upsertGeometryAnalysisResult(createGeometryAnalysisResultStore(),{identity:fresh.result.identity,kind:"basic-metrics",state:"ready",parameters,payload});
    const invalidated=invalidateObsoleteGeometryAnalysisResults(legacy);
    const entry=Object.values(invalidated.entries)[0];
    expect(entry.state).toBe("stale");expect(entry.payload).toEqual(payload);
    expect(invalidateObsoleteGeometryAnalysisResults(invalidated)).toBe(invalidated);
    const recomputed=executeGeometryAnalysisRequest({request,snapshot,registry,store:legacy});
    expect(recomputed.cacheHit).toBe(false);
    expect(recomputed.result.payload!.outputs.some(output=>output.id==="volume")).toBe(false);
    expect(invalidateObsoleteGeometryAnalysisResults(recomputed.store)).toBe(recomputed.store);
    const source={id:"object:sheet",label:"Sheet",lane:"source" as const,kind:"geometry-object",status:"current" as const,objectId:"sheet",currentRevision:0};
    const report=buildGeometryReport({features:[],store:legacy,atlas:{nodes:[source],edges:[],byId:new Map([[source.id,source]])},revisions:{sheet:0},selectedObjectId:"sheet",selectedObjectName:"Sheet"});
    expect(report.results[0]).toMatchObject({status:"stale",outputs:[]});
    expect(report.results[0].reason).toContain("implementation changed");
  });

  it("withholds unqualified section area and archives older section measurements", () => {
    const snapshot=createGeometryAnalysisSnapshot({mesh:triangle(),sourceObjectId:"sheet",sourceObjectName:"Sheet",snapshotSequence:1});
    const request=createGeometryAnalysisRequest({id:"section",kind:"section-analysis",snapshot,sourceRevision:0,domain:"curve",requestedOutputs:["scalar","warning"]});
    const registry=createGeometryAnalysisRegistry();
    const areaUnavailableReason="Section area is unavailable because the boundary is open.";
    const fresh=executeGeometryAnalysisRequest({request,snapshot,registry,store:createGeometryAnalysisResultStore(),
      context:{sectionSummary:{sectionLength:1,sectionEnclosedArea:null,areaUnavailableReason}}});
    const payload=fresh.result.payload!;
    expect(payload.outputs.map(output=>output.id)).toEqual(["section-length"]);
    expect(payload.warnings).toContain(areaUnavailableReason);
    expect(invalidateObsoleteGeometryAnalysisResults(fresh.store)).toBe(fresh.store);

    const legacyParameters={...fresh.result.parameters};
    delete legacyParameters.sectionImplementationVersion;
    const legacy=upsertGeometryAnalysisResult(createGeometryAnalysisResultStore(),{identity:fresh.result.identity,
      kind:"section-analysis",state:"ready",parameters:legacyParameters,payload});
    expect(Object.values(invalidateObsoleteGeometryAnalysisResults(legacy).entries)[0]).toMatchObject({state:"stale",payload});
  });

  it("keeps an old saved Inspector record historical and unable to drive the viewport", () => {
    const record={lifecycle:"saved",parameters:{},sourceRevision:0,warnings:[],payload:{volume:20/3}} as unknown as GeometryAnalysisInspectorRecord;
    const stale=markGeometryAnalysisRecordStale(record,0);
    expect(stale.lifecycle).toBe("stale");expect(stale.payload).toEqual(record.payload);
    expect(stale.warnings.join(" ")).toContain("implementation changed");
    expect(canGeometryResultDriveViewport(stale,0)).toBe(false);
  });

  it("withholds open-sheet volume at every translation and omits it from report outputs", () => {
    for (const z of [0,5,-100]) {
      expect(computeGeometryAnalysisBasicMetrics(triangle(z))).toMatchObject({area:.5,volume:null});
      const result=computeGeometryReportJob({id:"job",sourceId:"sheet",sourceName:"Sheet",sourceRevision:0,
        object:null,mesh:triangle(z),section:"measurements",options:DEFAULT_REPORT_OPTIONS});
      expect(result.payload!.outputs.some(output=>output.id==="volume")).toBe(false);
      expect(result.payload!.warnings.join(" ")).toContain("Enclosed volume withheld");
      expect(result.payload!.request.parameters.reportBasis).toBe("mesh");
    }
  });

  it("preserves translated closed-solid volume and rejects inconsistent winding", () => {
    const mesh=tetra();
    for (let i=0;i<mesh.positions.length;i++) mesh.positions[i]+=1000;
    expect(computeGeometryAnalysisBasicMetrics(mesh).volume).toBeCloseTo(1/6,10);
    [mesh.indices![0],mesh.indices![1]]=[mesh.indices![1],mesh.indices![0]];
    expect(computeGeometryAnalysisBasicMetrics(mesh).volume).toBeNull();
  });

  it("handles display meshes beyond the boundary verification limit without losing area or bounds", () => {
    const source = tetra();
    const positions = new Float32Array(150_001 * 3);
    positions.set(source.positions);
    const metrics = computeGeometryAnalysisBasicMetrics({ ...source, positions }, { verifyBoundary: true });

    expect(metrics.volume).toBeNull();
    expect(metrics.volumeReason).toMatch(/Enclosed volume withheld:.*verification exceeded its mesh-size limit/);
    expect(metrics.area).toBeCloseTo((3 + Math.sqrt(3)) / 2, 10);
    expect(metrics.surfaceCentroid).not.toBeNull();
    expect(metrics.centerOfMass).toBeNull();
    expect(metrics.bounds).toEqual({ min: [0, 0, 0], max: [1, 1, 1] });
  });

  it("qualifies enclosed volume consistently in Basic Metrics and Reports", () => {
    const registry = createGeometryAnalysisRegistry();
    const source = createGeometryObject("polyhedron", "prism");
    const shape = GEOMETRY_OBJECT_REGISTRY.polyhedron;

    for (const [twist, volume] of [[120, null], [0, 4]] as const) {
      source.params = { ...source.params, family: "prism", n: 4, radius: 1, height: 2, cap: true, twistAngle: twist };
      const geometry = shape.build(source.params);
      const mesh: SurfaceMeshData = {
        label: "Square prism", source: { kind: "proceduralObjects" },
        positions: Float32Array.from(geometry.getAttribute("position").array),
        indices: Uint32Array.from(geometry.getIndex()!.array),
      };
      geometry.dispose();

      const snapshot = createGeometryAnalysisSnapshot({ mesh, sourceObjectId: source.id, sourceObjectName: mesh.label,
        snapshotSequence: 1 });
      const request = createGeometryAnalysisRequest({ id: "prism-quick", kind: "basic-metrics", snapshot,
        sourceRevision: twist, domain: "object", requestedOutputs: ["scalar", "table"] });
      const quick = executeGeometryAnalysisRequest({ request, snapshot, registry, store: createGeometryAnalysisResultStore() });
      const report = computeGeometryReportJob({ id: "prism-report", sourceId: source.id, sourceName: mesh.label,
        sourceRevision: twist, object: source, mesh, section: "measurements", options: DEFAULT_REPORT_OPTIONS });

      for (const payload of [quick.result.payload!, report.payload!]) {
        expect(payload.basicMetrics?.volume).toBe(volume);
        expect(payload.basicMetrics?.area).toBeGreaterThan(15);
        expect(payload.basicMetrics?.bounds).not.toBeNull();
        expect(payload.outputs.map(output => output.id)).toEqual(volume === null
          ? ["area", "surface-centroid", "bounds"] : ["volume", "area", "surface-centroid", "center-of-mass", "bounds"]);
        expect(payload.basicMetrics?.surfaceCentroid).not.toBeNull();
        if (volume === null) expect(payload.basicMetrics?.centerOfMass).toBeNull();
        if (volume === null) expect(payload.warnings).toContain("Enclosed volume withheld: The boundary has intersecting triangles.");
      }
    }
  });

  it("recomputes saved Basic Metrics that used a vertex centroid", () => {
    const snapshot = createGeometryAnalysisSnapshot({ mesh: tetra(), sourceObjectId: "solid", sourceObjectName: "Solid", snapshotSequence: 1 });
    const request = createGeometryAnalysisRequest({ id: "new", kind: "basic-metrics", snapshot, sourceRevision: 0,
      domain: "object", requestedOutputs: ["scalar"] });
    const registry = createGeometryAnalysisRegistry();
    const fresh = executeGeometryAnalysisRequest({ request, snapshot, registry, store: createGeometryAnalysisResultStore() });
    const parameters = { ...fresh.result.parameters };
    parameters.basicMetricsImplementationVersion = 3;
    const payload = structuredClone(fresh.result.payload!);
    payload.provenance.algorithm = "triangulated-object-metrics-v3";
    payload.outputs = payload.outputs.filter(output => !["surface-centroid", "center-of-mass"].includes(output.id));
    payload.outputs.push({ id: "centroid", label: "Centroid", kind: "point", value: [0.25, 0.25, 0.25] });
    const legacy = upsertGeometryAnalysisResult(createGeometryAnalysisResultStore(), {
      identity: fresh.result.identity, kind: "basic-metrics", state: "ready", parameters, payload,
    });
    expect(Object.values(invalidateObsoleteGeometryAnalysisResults(legacy).entries)[0]).toMatchObject({ state: "stale", payload });
    expect(markGeometryAnalysisRecordStale({
      kind: "basic-metrics", lifecycle: "saved", parameters, sourceRevision: 0, warnings: [], payload,
    } as unknown as GeometryAnalysisInspectorRecord, 0)).toMatchObject({ lifecycle: "stale", payload });
    const recomputed = executeGeometryAnalysisRequest({ request, snapshot, registry, store: legacy });
    expect(recomputed.cacheHit).toBe(false);
    expect(recomputed.result.payload?.basicMetrics?.volume).toBeCloseTo(1 / 6, 12);
    expect(invalidateObsoleteGeometryAnalysisResults(recomputed.store)).toBe(recomputed.store);
  });

  it("labels legacy object-basis mesh measurements as discrete", () => {
    const result=computeGeometryReportJob({id:"job",sourceId:"sheet",sourceName:"Sheet",sourceRevision:0,
      object:null,mesh:triangle(),section:"measurements",options:DEFAULT_REPORT_OPTIONS});
    result.payload!.request.parameters.reportBasis="object";
    const source={id:"object:sheet",label:"Sheet",lane:"source" as const,kind:"geometry-object",status:"current" as const,objectId:"sheet",currentRevision:0};
    const model=buildGeometryReport({features:[],store:{version:2,entries:{job:result},history:[]},
      atlas:{nodes:[source],edges:[],byId:new Map([[source.id,source]])},revisions:{sheet:0},selectedObjectId:"sheet",selectedObjectName:"Sheet"});
    expect(model.results[0].basis).toContain("discrete display Mesh");
    expect(model.results[0].basis).not.toContain("exact chart");
  });

  it("does not certify a long parametric ellipsoid path across the seam", () => {
    const options={start:{u:.1,v:Math.PI/2},destination:{u:2*Math.PI-.1,v:Math.PI/2}};
    const canonical=analyzeIntrinsicGeometry({...options,definition:getGeometryExactSurfacePreset("sphere")});
    expect(canonical.curveArcLength).toBeCloseTo(.2,10);
    const ellipsoid=createGeometryObject("sphere","s");ellipsoid.transform.scale.x=2;
    const definition=geometryReportObjectSurface(ellipsoid,7)!;
    expect(definition.revision).toBe(7);expect(definition.units.position).toBe("scene-unit");
    const object=analyzeIntrinsicGeometry({...options,definition});
    expect(object.paths[0].length).toBeGreaterThan(6);
    expect(object.paths[0].complete).toBe(false);
    expect(object.preferredPathId).toBeNull();
    expect(object.curveArcLength).toBeNull();
    expect(object.warnings.join(" ")).toContain("unsolved preview");
  });

  it("keeps antipodal preview points on the unit sphere", () => {
    const result=analyzeIntrinsicGeometry({definition:getGeometryExactSurfacePreset("sphere"),start:{u:0,v:Math.PI/2},destination:{u:Math.PI,v:Math.PI/2}});
    for (const point of result.paths[0].points) expect(Math.hypot(...point)).toBeCloseTo(1,10);
  });

  it("differentiates Bézier endpoints without clamped-sample spikes", () => {
    const object=createGeometryObject("constructed","c"); object.params.constructionKind="curve-bezier";
    // Translation must not be amplified by the derivative stencil.
    object.transform.position={x:1e8,y:-1e8,z:1e8};
    const curve=geometryConstructionCurve(object)!;
    const p=[[-1.4,-.75*.55,0],[-1.4*.35,.75,.75*.35],[1.4*.3,-.75,-.75*.25],[1.4,.75*.55,.75*.2]];
    for (const t of [0,1e-5,.5,1-1e-5,1]) {
      const expected1=[0,1,2].map(a=>3*((1-t)**2*(p[1][a]-p[0][a])+2*(1-t)*t*(p[2][a]-p[1][a])+t*t*(p[3][a]-p[2][a])));
      const expected2=[0,1,2].map(a=>6*((1-t)*(p[2][a]-2*p[1][a]+p[0][a])+t*(p[3][a]-2*p[2][a]+p[1][a])));
      const expected3=[0,1,2].map(a=>6*(p[3][a]-3*p[2][a]+3*p[1][a]-p[0][a]));
      curve.derivative1(t).forEach((value,a)=>expect(value).toBeCloseTo(expected1[a],6));
      curve.derivative2(t).forEach((value,a)=>expect(value).toBeCloseTo(expected2[a],4));
      curve.derivative3(t).forEach((value,a)=>expect(value).toBeCloseTo(expected3[a],2));
    }
  });

  it("withholds smooth curvature at a declared polyline corner", () => {
    const object=createGeometryObject("constructed","polyline");object.params.constructionKind="curve-polyline";
    const frame=evaluateExactCurveFrame(geometryConstructionCurve(object)!,1/3);
    expect(frame.curvature).toBeNull();expect(frame.torsion).toBeNull();expect(frame.tangent).toBeNull();
  });

  it("leaves unrelated elements unmapped instead of inventing index correspondence", () => {
    const source=triangle(),target=triangle(100);
    expect(inferPromotionElementMappings({sourceMesh:source,promotedMesh:target})).toEqual({vertexMap:[[],[],[]],faceMap:[[]],edgeMap:[[],[],[]]});
    const trace=buildTraceMapForPromotion({sourceGeometryId:"s",meshId:"m",sourceMesh:source,promotedMesh:target});
    const relation=createGeometryMeshRelation({sourceGeometryId:"s",meshId:"m",sourceRevision:0,role:"derived-analysis-mesh",traceMap:trace.toSnapshot()});
    expect(mapGeometryMeshSelection({relation,direction:"mesh-to-geometry",kind:"face",indices:[0]})).toMatchObject({confidence:"unavailable",targetIndices:[]});
  });

  it("retains valid reordered correspondence with heuristic confidence", () => {
    const source=triangle(),target={positions:new Float32Array([0,1,0,0,0,0,1,0,0]),indices:new Uint32Array([1,2,0])};
    const trace=buildTraceMapForPromotion({sourceGeometryId:"s",meshId:"m",sourceMesh:source,promotedMesh:target});
    const relation=createGeometryMeshRelation({sourceGeometryId:"s",meshId:"m",sourceRevision:0,role:"derived-analysis-mesh",traceMap:trace.toSnapshot()});
    expect(mapGeometryMeshSelection({relation,direction:"mesh-to-geometry",kind:"face",indices:[0]})).toMatchObject({confidence:"heuristic",targetIndices:[0]});
  });

  it("does not upgrade legacy traces without a strategy to exact", () => {
    const source=triangle(),trace=buildTraceMapForPromotion({sourceGeometryId:"s",meshId:"m",sourceMesh:source,promotedMesh:source}).toSnapshot();
    for(const entries of Object.values(trace.provenanceByMesh)) for(const entry of entries) delete entry.params?.strategy;
    const relation=createGeometryMeshRelation({sourceGeometryId:"s",meshId:"m",sourceRevision:0,role:"derived-analysis-mesh",traceMap:trace});
    expect(mapGeometryMeshSelection({relation,direction:"mesh-to-geometry",kind:"face",indices:[0]}).confidence).toBe("heuristic");
  });

  it("does not compact malformed source face indices into false provenance", () => {
    const source={...triangle(),indices:new Uint32Array([99,1,2,0,1,2])};
    expect(inferPromotionElementMappings({sourceMesh:source,promotedMesh:triangle()}).faceMap).toEqual([[]]);
  });

  it("honors disabled welding and the selected weld tolerance", () => {
    const source=triangle();
    const duplicated={positions:new Float32Array([...source.positions,...source.positions]),indices:new Uint32Array([0,1,2,3,4,5])};
    const promote=(welding:boolean,weldTolerance=1e-6)=>promoteGeometryToMesh({mesh:duplicated,promotionMode:"analysis_ready_mesh",registerSceneRelation:false,registerTraceInGlobalMap:false,tessellationPreset:{welding,weldTolerance}});
    expect(promote(false).metadata.vertexCount).toBe(6);
    expect(promote(true).metadata.vertexCount).toBe(3);
    duplicated.positions[9]=.001;
    expect(promote(true,1e-5).metadata.vertexCount).toBe(4);
    expect(promote(true,.01).metadata.vertexCount).toBe(3);
  });

  it("makes unapplied tessellation controls explicit", () => {
    const html=renderToStaticMarkup(<GeometryTessellationSettingsPanel value={DEFAULT_GEOMETRY_TESSELLATION_PRESET} onChange={()=>{}}/>);
    expect(html).toContain("Only welding and its tolerance are applied here");
    expect(html).toMatch(/Chord tolerance<input disabled/);
  });

  it("triangulates concave polygons with the correct area and winding", () => {
    const vertices=[[0,0],[3,0],[3,3],[2,3],[2,1],[1,1],[1,3],[0,3]].map(([x,y])=>({x,y,z:0}));
    for (const points of [vertices,[...vertices].reverse()]) {
      const result=buildGeometryRenderData({polygons:[{vertices:points}]});
      expect(result.diagnostics).toEqual([]);
      expect(computeGeometryAnalysisBasicMetrics(result.mesh!).area).toBeCloseTo(7,10);
      const positions=result.mesh!.positions,sign=points===vertices?1:-1;
      for(let i=0;i<positions.length;i+=9) {
        const cross=(positions[i+3]-positions[i])*(positions[i+7]-positions[i+1])-(positions[i+4]-positions[i+1])*(positions[i+6]-positions[i]);
        expect(cross*sign).toBeGreaterThan(0);
      }
    }
  });

  it("withholds invalid polygon fills with diagnostics", () => {
    for(const vertices of [
      [{x:0,y:0,z:0},{x:1,y:1,z:0},{x:0,y:1,z:0},{x:1,y:0,z:0}],
      [{x:0,y:0,z:0},{x:1,y:0,z:0},{x:1,y:1,z:.5},{x:0,y:1,z:0}],
    ]) {
      const result=buildGeometryRenderData({polygons:[{vertices}]});
      expect(result.mesh).toBeNull();expect(result.diagnostics[0]).toContain("withheld");
    }
  });
});
