import {supportsAdaptiveImplicitAst} from "./atlasImplicitIntervals";
import {bindAtlasExpression} from "./atlasExpression";
import {atlasParameters,surfaceAtlasRegistry,type AtlasEntry,type AtlasRepresentation,type AtlasAvailability} from "./atlasRegistry";
import {parseGraph2DExpression} from "../graph2dExpression";
import {createSurfaceDocument,normalizeSurfaceDocument,type SurfaceDocument} from "../surfaceDocument";
export type ImplicitBox=readonly [number,number,number,number,number,number];
const box=(raw:unknown):ImplicitBox=>{
  if(!Array.isArray(raw)||raw.length!==6||!raw.every(n=>typeof n==="number"&&Number.isFinite(n)&&Math.abs(n)<=1e4)
    ||raw.some((n,i)=>!(i%2)&&n>=raw[i+1]))throw new TypeError("Invalid bounded implicit box.");
  return raw.slice() as unknown as ImplicitBox;
};
const singularPreviewIds=new Set(["horn-torus","cassini-surface","cayley-nodal-cubic","kummer-quartic-mu2","fresnel-wave-surface","kiss-surface"]);
export const atlasRequiresAdaptivePreview=(document:SurfaceDocument)=>document.source.parameters.adaptiveSingularityPreview===true||singularPreviewIds.has(String(document.source.parameters.candidateId));
/** Independent bounded contour path, not the parametric Surface editor gate. */
export function checkAtlasImplicitSurface(entry:AtlasEntry,rep:AtlasRepresentation,values:Readonly<Record<string,number>>):AtlasAvailability{
  try {
    const p=atlasParameters(entry,values);
    if(rep.kind!=="implicit"||!["equivalent","both_branches"].includes(rep.relationToCanonical??"")||rep.constraints?.length)
      throw new TypeError("Only equivalent unfiltered implicit loci can be contoured.");
    const adaptive=singularPreviewIds.has(entry.id);
    if(entry.requiresCapabilities.some(c=>!["implicit-contouring","implicit-differential",...(adaptive?["singularity-masks"]:[])].includes(c)))
      throw new TypeError("Requires additional singularity, seam, domain or topology qualification.");
    box(rep.plotBox);
    const expression=bindAtlasExpression(rep.expressions.F!,p,["x","y","z"],"graph");
    if(adaptive){const parsed=parseGraph2DExpression(expression,["x","y","z"]);if(!parsed.ok||!supportsAdaptiveImplicitAst(parsed.ast))throw new TypeError("Adaptive polynomial/rational contour unavailable.");}
    bindAtlasExpression(rep.expressions.F!,p,["x","y","z"],"surface");
    return {available:true};
  }catch(error){return {available:false,reason:(error as Error).message};}
}
export function createAtlasImplicitSurfaceDocument(id:string,values:Readonly<Record<string,number>>={},index?:number){
  const entry=surfaceAtlasRegistry.get(id);
  if(!entry)throw new TypeError("Unknown Surface reference.");
  const i=index??entry.canonicalRepresentation,rep=entry.representations[i];
  if(!rep)throw new TypeError("Unknown representation.");
  const p=atlasParameters(entry,values),available=checkAtlasImplicitSurface(entry,rep,p);
  if(!available.available)throw new TypeError(available.reason);
  return createSurfaceDocument({stableKey:["atlas-implicit-v1",id,i,p],metadata:{title:entry.name+" (implicit preview)"},
    source:{representation:"implicit",domain:{kind:"implicit-box",bounds:box(rep.plotBox)},units:{length:"unitless",angle:"rad"},
      orientation:{convention:"level-gradient",sign:1},definition:{familyId:"atlas.implicit.v1."+id,expressions:{F:bindAtlasExpression(rep.expressions.F!,p,["x","y","z"],"graph")}},
      parameters:{candidateId:id,candidateRepresentation:i,candidateParameters:p,candidateSource:entry.source.url,boundedContourOnly:true,...(singularPreviewIds.has(id)?{adaptiveSingularityPreview:true}:{})},branchPolicy:null}});
}
/** Validated mathematical source for an arbitrary bounded implicit SurfaceDocument. */
export function atlasImplicitSource(document:SurfaceDocument){
  const valid=normalizeSurfaceDocument(document);
  if(!valid.ok)throw new TypeError(valid.errors.join(" "));
  const s=valid.value.source,d=s.domain as {kind:string;bounds:unknown};
  if(s.representation!=="implicit"||d.kind!=="implicit-box")throw new TypeError("Expected bounded implicit source.");
  const bounds=box(d.bounds),expression=s.definition.expressions?.F??"";
  const parsed=parseGraph2DExpression(expression,["x","y","z"]);
  if(!parsed.ok)throw new TypeError("Implicit formula rejected by native parser.");
  return {bounds,expression,ast:parsed.ast};
}
/** The legacy native 3D editor only supports centered cubes. Never silently change a reference box. */
export function atlasImplicitEditorSeed(document:SurfaceDocument){
  if(atlasRequiresAdaptivePreview(document))return null;
  const {bounds,expression}=atlasImplicitSource(document),h=bounds[1];
  if(h<.2||bounds.some((n,i)=>n!==(i%2?h:-h)))return null;
  try {return {halfExtent:h,expression:bindAtlasExpression(expression.replaceAll("^","**"),{},["x","y","z"],"surface")};}
  catch{return null;}
}
