import {describe,it,expect} from "vitest";
import {BoxGeometry,Vector3} from "three";
import {REPORT_OBJECT_VIEWS,REPORT_FIGURE_LIMIT,normalizeReportFigures,addReportFigure,reportFigureFreshness,reportFiguresForSnapshot,type GeometryReportFigure} from "./reportFigures";
import {reportObjectCamera,reportViewDirection} from "./renderReportObjectView";
import {createGeometryReportEvidence,geometryReportEvidenceCsv,type GeometryReportModel} from "./geometryReport";
import {restoreGeometryStudy,serializeGeometryStudy,DEFAULT_GEOMETRY_STUDY_SETTINGS} from "./geometryStudy";
import {DEFAULT_REPORT_OPTIONS} from "./reportComputation";
import {DEFAULT_EVIDENCE_LAYER} from "./evidenceLayers";
import {createGeometryAnalysisResultStore} from "./analysisInfrastructure";
const raster="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==";
const figure=(id="box-top"):GeometryReportFigure=>({id,sourceId:"box",sourceLabel:"Box",sourceRevision:2,fingerprint:"mesh-r2",view:"top",createdAt:"2026-12-04T10:00:00Z",dataUrl:raster,width:640,height:420,sourceRevisions:{box:2},caption:"Top · +Y · opaque display geometry"});
describe("Geometry report views and recorded figures",()=>{
  it("fits all world-transformed bounds in each labelled orthographic camera",()=>{
    const geometry=new BoxGeometry(2,1,3).rotateZ(.37).translate(4,-2,7),positions=Float32Array.from(geometry.getAttribute("position").array),before=positions.slice(),mesh={label:"Box",source:{kind:"detachedMesh" as const},positions,indices:Uint32Array.from(geometry.index!.array)};
    for(const view of REPORT_OBJECT_VIEWS){const {camera,center}=reportObjectCamera(mesh,view);
      expect(camera.position.clone().normalize().dot(reportViewDirection(view))).toBeCloseTo(1,8);
      for(let i=0;i<positions.length;i+=3){const p=new Vector3().fromArray(positions,i).sub(center).project(camera);expect(Math.abs(p.x)).toBeLessThan(.86);expect(Math.abs(p.y)).toBeLessThan(.86);expect(p.z).toBeGreaterThan(-1);expect(p.z).toBeLessThan(1);}}
    expect(positions).toEqual(before);
  });
  it("retains immutable source revisions and marks changed or missing scene objects",()=>{
    const recorded=figure(),image=recorded.dataUrl;
    expect(reportFigureFreshness(recorded,[{id:"box",revision:2}])).toBe("recorded");
    expect(reportFigureFreshness(recorded,[{id:"box",revision:3}])).toBe("stale");expect(reportFigureFreshness(recorded,[])).toBe("missing");
    expect(reportFigureFreshness(recorded,[{id:"box",revision:2}],"changed-mesh-at-same-revision")).toBe("stale");
    expect(recorded.dataUrl).toBe(image);expect(reportFiguresForSnapshot([recorded],[recorded])).toHaveLength(1);
  });
  it("rejects external/SVG/oversized images and preserves existing figures when full",()=>{
    expect(normalizeReportFigures([{...figure(),dataUrl:"https://example.com/image.jpg"},{...figure(),dataUrl:"data:image/svg+xml;base64,PHN2Zz4="}])).toEqual([]);
    const full=Array.from({length:REPORT_FIGURE_LIMIT},(_,i)=>figure(`view-${i}`));const result=addReportFigure(full,figure("new-view"));
    expect(result.error).toContain("budget full");expect(result.figures).toEqual(full);
    expect(normalizeReportFigures([{...figure(),dataUrl:`data:image/jpeg;base64,${"A".repeat(128*1024)}`}])).toEqual([]);
  });
  it("carries figure pixels in JSON evidence and Projects, with metadata-only CSV rows",()=>{
    const model={selectedObjectId:"box",selectedObjectName:"Box",selectedRevision:2,sceneObjectCount:1,sources:[{id:"box",label:"Box",revision:2,status:"current",currentResults:0,affectedResults:0,area:null,volume:null}],features:[],results:[],lineage:[],lineageGroups:[],edge:null} as GeometryReportModel;
    const evidence=createGeometryReportEvidence(model,undefined,[figure()]);expect(evidence.figures?.[0].dataUrl).toBe(raster);
    const csv=geometryReportEvidenceCsv(evidence);expect(csv).toContain('"figure"');expect(csv).toContain('"top"');expect(csv).not.toContain(raster);
    const saved=serializeGeometryStudy({schema:"math3d.geometry-study/v1",reports:[evidence],options:DEFAULT_REPORT_OPTIONS,settings:{...DEFAULT_GEOMETRY_STUDY_SETTINGS,objectView:"top"},layer:DEFAULT_EVIDENCE_LAYER,field:null,results:createGeometryAnalysisResultStore(),revisions:{box:2},figures:[figure()]});
    const restored=restoreGeometryStudy(saved)!;expect(restored.figures).toEqual([figure()]);expect(restored.reports[0].figures).toEqual([figure()]);expect(restored.settings.objectView).toBe("top");
  });
});
