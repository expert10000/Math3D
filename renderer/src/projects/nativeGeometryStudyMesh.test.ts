import {describe,it,expect} from "vitest";
import {createAtlasReference,createAtlasSurfaceDocument,createMath3DProject,createMixedWorkspaceDocument,updateAtlasSurfaceDocument} from "@math3d/core";
import {qualifyNativeGeometryStudy,nativeGeometryQualificationJson} from "../surfaceAnalysis/nativeGeometryQualification";
import {runNativeGeometryStudy,nativeStudyMeshMatches} from "../surfaceAnalysis/nativeGeometryStudy";
import {createNativeGeometryStudyMesh,nativeGeometryMeshBinding} from "./nativeGeometryStudyMesh";
import {captureProjectResources,exportProjectPackage,parseProjectPackage} from "./projectResources";
import {savedMeshSurfaceSource,savedSurfaceMeshLinks} from "./savedSurfaceMesh";
import {geometryReportObjectSurface} from "../geometry/reportSurfaceSource";
import {nativeGeometryStudySource} from "../geometry/nativeGeometryStudySource";
import type {GeometryObject} from "../geometry/proceduralObjects";

describe("MK-D07 Project and Geometry integration",()=>{
  it("promotes exactly the study buffer, keeps lineage and requalifies after project package reopen",()=>{
    const surface=createAtlasSurfaceDocument(createAtlasReference("torus"));
    const workspace=createMixedWorkspaceDocument({entries:[{module:"surface",checkpoint:surface,expected:surface.identity,replay:null}],
      activeDocumentIds:[surface.identity.id],relations:[],results:[],artifacts:[],constructions:[],committedSelection:null});
    const study=runNativeGeometryStudy(surface,{levels:[9]});
    const result=createNativeGeometryStudyMesh(workspace,surface,study,9),mesh=result.adapter.document();
    expect(mesh.source.resource.checksum).toBe(study.report.levels[0]!.meshChecksum);
    expect(nativeGeometryMeshBinding(result.workspace,surface,mesh)?.side).toBe(9);
    expect(savedMeshSurfaceSource(result.workspace,mesh.identity.id)?.current).toBe(true);
    expect(savedSurfaceMeshLinks(result.workspace,surface,new Map([[mesh.identity.id,result.adapter]]) )[0]?.current).toBe(true);
    const repeated=createNativeGeometryStudyMesh(result.workspace,surface,study,9);
    expect(repeated.existing).toBe(true);
    expect(repeated.workspace.entries).toHaveLength(2);
    const project=createMath3DProject(result.workspace,{stableKey:"D07-native-geometry-reopen"});
    const resources=captureProjectResources(project,item=>result.adapter.resources.bytes(item.reference as never));
    const reopened=parseProjectPackage(exportProjectPackage(project,resources));
    const source=reopened.project.workspace.entries.find(e=>e.module==="surface")?.checkpoint;
    const target=reopened.project.workspace.entries.find(e=>e.module==="mesh")?.checkpoint;
    if(source?.format!=="math3d.surface-document"||target?.format!=="math3d.mesh-document")throw new Error("Missing reopened document");
    const binding=nativeGeometryMeshBinding(reopened.project.workspace,source,target);
    expect(binding?.checksum).toBe(mesh.source.resource.checksum);
    const reproduced=runNativeGeometryStudy(source,binding!.options);
    expect(nativeStudyMeshMatches(reproduced,source,9,binding!.checksum)).toBe(true);
    expect(reproduced.reportHash).toBe(binding!.reportHash);
    const originalQualification=qualifyNativeGeometryStudy(study,surface);
    const reopenedQualification=qualifyNativeGeometryStudy(reproduced,source);
    expect(originalQualification.report.status).toBe("qualified");
    expect(nativeGeometryQualificationJson(reopenedQualification)).toBe(nativeGeometryQualificationJson(originalQualification));
    const updated=updateAtlasSurfaceDocument(source,createAtlasReference("torus",{R:2,r:.6}));
    expect(nativeGeometryMeshBinding(reopened.project.workspace,updated,target)).toBeNull();
    expect(qualifyNativeGeometryStudy(reproduced,updated).report.status).toBe("invalid");
    expect(()=>createNativeGeometryStudyMesh(reopened.project.workspace,updated,study,9)).toThrow();
  });
  it("checks all supported procedural Geometry charts against existing world-coordinate analytical definitions",()=>{
    for(const [type,params] of [["plane",{axis:"xz",width:2,height:3}],["sphere",{radius:1.6}],
      ["cylinder",{radiusTop:1.2,radiusBottom:1.2,height:3}],["torus",{radius:2,tube:.6,arc:5}]] as const){
      const object:GeometryObject={id:"d07-"+type,type,name:type,params:{...params},visible:true,material:{},
        transform:{position:{x:1,y:-2,z:3},rotation:{x:20,y:10,z:30},scale:{x:-1.2,y:.8,z:1.1}}};
      const exact=geometryReportObjectSurface(object,4),source=nativeGeometryStudySource(object,4,exact);
      expect(source).not.toBeNull();
      const study=runNativeGeometryStudy(source!,{levels:[9]});
      expect(study.report.levels[0]?.compared).toBeGreaterThan(0);
      expect(study.report.source.source.parameters.geometryObjectRevision).toBe(4);
      const q=qualifyNativeGeometryStudy(study,source!);
      expect(q.report.checks.find(c=>c.id==="analytic-curvature")?.status).toBe("unavailable");
      expect(q.report.status).not.toBe("qualified");
    }
  });
});

