import {probeAtlasImplicitSurface,certifyAtlasQuadraticSingularity,type AtlasPoint3,type SurfaceDocument} from "@math3d/core";
import {extractAdaptiveAtlasImplicitMesh,type extractAtlasImplicitMesh} from "./atlasImplicitMesh";
import {analyzeAtlasMeshTopology} from "./atlasMeshTopology";
type Mesh=ReturnType<typeof extractAdaptiveAtlasImplicitMesh>|ReturnType<typeof extractAtlasImplicitMesh>;
export type AtlasCurvatureSample={point:AtlasPoint3;mean:number;gaussian:number;directions:readonly [AtlasPoint3,AtlasPoint3]|null};
/** Bounded, deterministic vertex sampling of the native AD curvature field.
 * No interpolation across masked cells or singularities. */
export function sampleAtlasCurvatureField(document:SurfaceDocument,mesh:Mesh,limit=192):AtlasCurvatureSample[]{
  const count=mesh.indices.length,step=Math.max(1,Math.ceil(count/Math.max(1,Math.min(384,limit)))),seen=new Set<string>(),samples:AtlasCurvatureSample[]=[];
  for(let i=0;i<count;i+=step){const j=mesh.indices[i]!,point:AtlasPoint3=[mesh.positions[3*j]!,mesh.positions[3*j+1]!,mesh.positions[3*j+2]!],key=point.join(",");
    if(seen.has(key))continue;seen.add(key);const p=probeAtlasImplicitSurface(document,point);
    if(p.status==="regular-level"&&p.mean!==null&&p.gaussian!==null)samples.push({point,mean:p.mean,gaussian:p.gaussian,directions:p.principalDirections});}
  return samples;
}
/** Coarse/fine conforming independent meshes: no hanging-node stitching claim. */
export function studyAtlasImplicitResolution(document:SurfaceDocument,depths:readonly number[]=[4,5,6]){
  if(!depths.length||depths.length>3||new Set(depths).size!==depths.length)throw Error("Choose one to three distinct depths.");
  return depths.map(depth=>{const mesh=extractAdaptiveAtlasImplicitMesh(document,depth),a=mesh.adaptive;
    return {depth,cells:mesh.cells,triangles:mesh.indices.length/3,active:a.activeCells,pruned:a.pruned,masked:a.maskedCritical+a.maskedDomain+a.maskedAmbiguous,unresolved:a.unresolved,maxLocalDistanceProxy:a.maxLocalDistanceProxy,maxEdgeBracket:a.maxEdgeBracket};});
}
export function atlasSurfaceStudyReport(document:SurfaceDocument,mesh:Mesh,extra:Record<string,unknown>={}){
  if(document.identity.structuralHash!==mesh.sourceHash)throw Error("Mesh/source mismatch.");
  return {schema:"math3d.atlas.surface-study.v1",source:document,sourceHash:mesh.sourceHash,
    certificate:certifyAtlasQuadraticSingularity(document),meshTopology:analyzeAtlasMeshTopology(mesh.positions,mesh.indices),
    triangles:mesh.indices.length/3,maxResidual:mesh.maxResidual,study:extra,scope:"Exact rational quadratic certificate separate from sampled mesh topology, curvature and path estimates."};
}
