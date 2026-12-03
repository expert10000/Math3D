import {describe,it,expect} from "vitest";
import {BoxGeometry} from "three";
import {GEOMETRY_OBJECT_REGISTRY,createGeometryObject} from "./proceduralObjects";
import {computeGeometryEvidenceField,geometryEvidenceProbe,DEFAULT_EVIDENCE_LAYER} from "./evidenceLayers";
import {renderGeometryEvidence} from "./evidenceLayerRendering";
import {geometryConstructionCurve,geometryConstructionSurface} from "./constructionAnalysisSource";
import {computeGeometryReportJob,DEFAULT_REPORT_OPTIONS} from "./reportComputation";
import {serializeGeometryStudy,restoreGeometryStudy,DEFAULT_GEOMETRY_STUDY_SETTINGS} from "./geometryStudy";
import {createGeometryAnalysisResultStore} from "./analysisInfrastructure";
import {createGeometryDocument,replaceGeometryDocumentDisplay,serializeGeometryDocument,normalizeGeometryDocument} from "@math3d/core";
import {geometryDisplayFromEditor} from "../projects/nativeGeometryRestore";
const meshFor=(object:ReturnType<typeof createGeometryObject>)=>{const geometry=GEOMETRY_OBJECT_REGISTRY[object.type].build(object.params);return {positions:Float32Array.from(geometry.getAttribute("position").array),indices:geometry.index?Uint32Array.from(geometry.index.array):null};};
describe("Geometry Evidence Layers",()=>{
  it("maps the actual torus to both signs of K and renders vertex colors and direction glyphs",()=>{
    const object=createGeometryObject("torus","ring"),mesh=meshFor(object);
    const field=computeGeometryEvidenceField({sourceId:object.id,sourceRevision:3,object,mesh,basis:"object"});
    const valid=field.K.filter((value):value is number=>value!==null);
    expect(Math.min(...valid)).toBeLessThan(0);expect(Math.max(...valid)).toBeGreaterThan(0);
    expect(field.coverage.valid).toBeGreaterThan(field.quality.length*.8);
    expect(Object.values(field.coverage).reduce((a,b)=>a+b,0)).toBe(field.quality.length);
    const rendering=renderGeometryEvidence(field,{...DEFAULT_EVIDENCE_LAYER,enabled:true,sourceId:object.id,directions:true});
    expect(rendering.mesh.colors?.length).toBe(mesh.positions.length);expect(rendering.glyphs[0].positions.length).toBeGreaterThan(0);
    const i=field.K.findIndex(value=>value!==null&&value<0);expect(geometryEvidenceProbe(field,i)).toMatchObject({quality:"valid",method:"exact-source-chart"});
  });
  it("withholds sharp edges on a coarse box and exposes unsupported or boundary quality",()=>{
    const object=createGeometryObject("box","box");
    const field=computeGeometryEvidenceField({sourceId:object.id,sourceRevision:0,object,mesh:meshFor(object),basis:"mesh"});
    expect(field.coverage.sharp).toBe(field.quality.length);expect(field.K.every(value=>value===null)).toBe(true);
    expect(geometryEvidenceProbe(field,0)?.reason).toContain("Sharp edge");
  });
  it("reports exact planar box regions while withholding corner values and non-unique directions",()=>{
    const object=createGeometryObject("box","planar-box");
    const input={id:"box-source",sourceId:object.id,sourceName:object.name,sourceRevision:0,object,mesh:meshFor(object),section:"surfaces" as const,options:DEFAULT_REPORT_OPTIONS};
    const result=computeGeometryReportJob(input);
    expect(result.payload?.outputs.find(output=>output.id==="K")).toMatchObject({value:0,label:expect.stringContaining("planar face interiors")});
    expect(result.payload?.evidenceField?.coverage.sharp).toBe(input.mesh.positions.length/3);
    expect(result.payload?.evidenceField?.K.every(value=>value===null)).toBe(true);
    expect(()=>computeGeometryReportJob({...input,options:{...DEFAULT_REPORT_OPTIONS,basis:"mesh"}})).toThrow("No smooth interior samples");
    object.params.widthSegments=object.params.heightSegments=object.params.depthSegments=4;
    const refined=computeGeometryEvidenceField({...input,mesh:meshFor(object),basis:"object"});
    expect(refined.method).toBe("piecewise-planar-source");expect(refined.coverage.valid).toBeGreaterThan(0);
    expect(refined.K.filter(value=>value!==null).every(value=>value===0)).toBe(true);
    expect(refined.directionValid.every(value=>value===0)).toBe(true);
  });
  it("follows actual constructed curve and patch evaluators and reports sampled fidelity",()=>{
    const object=createGeometryObject("constructed","curve");object.params.constructionKind="curve-bezier";
    const curve=geometryConstructionCurve(object)!;expect(curve.evaluate(.5).every(Number.isFinite)).toBe(true);
    const run=computeGeometryReportJob({id:"curve-job",sourceId:object.id,sourceName:object.name,sourceRevision:0,object,mesh:meshFor(object),section:"curves",options:DEFAULT_REPORT_OPTIONS});
    expect(run.payload?.request.parameters.curveDefinitionId).toBe("construction:curve");
    expect(run.payload?.provenance.algorithm).toBe("construction-source-sampled-derivatives-v1");
    for(const kind of ["surface-extrude","surface-revolve","surface-sweep","surface-bspline"]){object.params.constructionKind=kind;
      const source=geometryConstructionSurface(object)!;expect(source.evaluate(.3,.4).every(Number.isFinite)).toBe(true);
      const field=computeGeometryEvidenceField({sourceId:object.id,sourceRevision:0,object,mesh:meshFor(object),basis:"object"});
      expect(field.coverage.uncertain,JSON.stringify({kind,coverage:field.coverage})).toBeGreaterThan(0);expect(field.method).toBe("source-chart-finite-differences");}
  });
  it("round-trips study state through a Geometry document without changing source identity",()=>{
    const object=createGeometryObject("torus","saved-ring");const field=computeGeometryEvidenceField({sourceId:object.id,sourceRevision:2,object,mesh:meshFor(object),basis:"object"});
    const study=serializeGeometryStudy({schema:"math3d.geometry-study/v1",reports:[],options:DEFAULT_REPORT_OPTIONS,settings:{...DEFAULT_GEOMETRY_STUDY_SETTINGS,checked:[object.id],before:2,after:1},
      layer:{...DEFAULT_EVIDENCE_LAYER,enabled:true,sourceId:object.id,quantity:"H",directions:true},field,results:createGeometryAnalysisResultStore(),revisions:{[object.id]:2}});
    const doc=createGeometryDocument({source:{geometry:null,objects:[object],surfaces:[],constructions:[],relationships:[],parameters:{},extensions:{}}});
    const saved=replaceGeometryDocumentDisplay(doc,{...doc.display,study});
    expect(saved.identity).toEqual(doc.identity);
    const parsed=normalizeGeometryDocument(JSON.parse(serializeGeometryDocument(saved)));expect(parsed.ok).toBe(true);if(!parsed.ok)return;
    const restored=restoreGeometryStudy(parsed.value.display.study)!;
    expect(restored.settings).toMatchObject({checked:[object.id],before:2,after:1});expect(restored.layer).toMatchObject({quantity:"H",enabled:true,directions:true});
    expect(restored.field?.K).toEqual(field.K);expect(geometryDisplayFromEditor(doc,saved).study).toEqual(study);
  });
});
