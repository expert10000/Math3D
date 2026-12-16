import {atlasImplicitSource,normalizeSurfaceDocument,type SurfaceDocument} from "@math3d/core";
import {extractAdaptiveAtlasImplicitMesh,extractAtlasImplicitMesh} from "./atlasImplicitMesh";
type Mesh=ReturnType<typeof extractAtlasImplicitMesh>|ReturnType<typeof extractAdaptiveAtlasImplicitMesh>;
export const ATLAS_PREVIEW_RECEIPT_MAX_BYTES=1_000_000;
export type AtlasPreviewSettings={method:"adaptive";depth:number}|{method:"uniform";cells:number};
export function atlasImplicitPreviewEvidence(document:SurfaceDocument,mesh:Mesh,settings:AtlasPreviewSettings){
  if(mesh.sourceHash!==document.identity.structuralHash)throw Error("Mesh/source mismatch.");
  if(settings.method==="adaptive"?(!("adaptive" in mesh)||settings.depth!==mesh.adaptive.depth):("adaptive" in mesh||mesh.cells!==settings.cells))throw Error("Mesh/settings mismatch.");
  const {expression,bounds}=atlasImplicitSource(document);
  const stats="adaptive" in mesh?mesh.adaptive:null;
  return {schema:"math3d.atlas.implicit-preview.v1" as const,sourceHash:mesh.sourceHash,source:document,expression,bounds,settings,
    evidence:{triangleCount:mesh.indices.length/3,vertexCount:mesh.positions.length/3,sampleCount:mesh.sampleCount,maxResidual:mesh.maxResidual,
      adaptive:stats?{...stats,branches:{...stats.branches,triangleBranchIds:undefined,branches:stats.branches.branches.slice(0,100)}}:null,
      topologyCertified:false,scope:"bounded preview; connectivity and local error are sampled estimates"}};
}
/** Validate the exact source and bounded settings and recompute; never trust imported receipt geometry or derived evidence. */
export function restoreAtlasImplicitPreview(document:SurfaceDocument,json:string):{settings:AtlasPreviewSettings;mesh:Mesh}{
  if(new TextEncoder().encode(json).length>ATLAS_PREVIEW_RECEIPT_MAX_BYTES)throw Error("Receipt exceeds 1 MB.");
  const r=JSON.parse(json);
  if(!r||r.schema!=="math3d.atlas.implicit-preview.v1"||r.sourceHash!==document.identity.structuralHash)throw Error("Receipt belongs to a different source or schema.");
  const valid=normalizeSurfaceDocument(r.source);
  if(!valid.ok||valid.value.identity.structuralHash!==document.identity.structuralHash)throw Error("Receipt source is invalid or does not match.");
  const settings=r.settings;
  if(settings?.method==="adaptive"&&Number.isInteger(settings.depth)&&settings.depth>=4&&settings.depth<=6){
    return {settings:{method:"adaptive",depth:settings.depth},mesh:extractAdaptiveAtlasImplicitMesh(document,settings.depth)};
  }
  if(settings?.method==="uniform"&&Number.isInteger(settings.cells)&&settings.cells>=8&&settings.cells<=48){
    return {settings:{method:"uniform",cells:settings.cells},mesh:extractAtlasImplicitMesh(document,settings.cells)};
  }
  throw Error("Invalid receipt meshing settings.");
}
export function exportAtlasImplicitObj(mesh:Mesh){
  if(mesh.indices.length/3>160000)throw Error("OBJ export limited to 160,000 preview triangles.");
  const lines=["# Math3D bounded implicit preview; not topology-certified","# source "+mesh.sourceHash];
  for(let i=0;i<mesh.positions.length;i+=3)lines.push("v "+[mesh.positions[i],mesh.positions[i+1],mesh.positions[i+2]].join(" "));
  const branches="adaptive" in mesh&&mesh.adaptive.branches.status==="sampled"?mesh.adaptive.branches.triangleBranchIds:null;
  let previous=-1;
  for(let i=0;i<mesh.indices.length;i+=3){
    const id=branches?.[i/3]??0;
    if(id!==previous){lines.push("g "+(id?"patch_"+id:"unclassified"));previous=id;}
    lines.push("f "+[mesh.indices[i]!+1,mesh.indices[i+1]!+1,mesh.indices[i+2]!+1].join(" "));
  }
  return lines.join("\n")+"\n";
}
