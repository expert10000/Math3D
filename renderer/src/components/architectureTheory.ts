import { ARCHITECTURE_PROJECTION, MATHEMATICAL_SURFACE_ATLAS_URL, atlasReferenceUrl,
  createAtlasReference, type ArchitectureCapability, type AtlasSurfaceReference } from "@math3d/core";
import { architectureLink, type ArchitectureSelection } from "./architectureNavigation";

const handbook="https://expert10000.github.io/Math3D/surface-handbook/surfaces/";
export type ArchitectureTheoryTopic=Readonly<{title:string;definition:string;assumptions:string;path:string;href:string}>;
const topic=(title:string,definition:string,assumptions:string,path:string):ArchitectureTheoryTopic=>({
  title,definition,assumptions,path:"docs/surface-handbook/surfaces/"+path,href:handbook+path.replace(/index\.md$/,"").replace(/\.md$/,"/")});
const regularity=topic("Regular parametrizations","A regular chart has linearly independent tangent derivatives. The metric G is the Gram matrix of those derivatives.","A chart may be degenerate at a pole even if the surface is smooth.","foundations/regularity.md");
const metric=topic("First fundamental form","E = xᵤ·xᵤ, F = xᵤ·xᵥ, G = xᵥ·xᵥ. A regular chart has EG − F² > 0.","The inverse metric is defined only for a qualified regular chart.","foundations/first-fundamental-form.md");
const second=topic("Second fundamental form","L = n·xᵤᵤ, M = n·xᵤᵥ, N = n·xᵥᵥ.","A chosen normal changes signed mean and principal curvatures, not Gaussian curvature.","foundations/second-fundamental-form.md");
const curvature=topic("Gaussian curvature","K = (LN − M²)/(EG − F²). Mean curvature H is half the trace of the shape operator.","Compare matching units, orientation and chart coordinates; exclude invalid samples.","curvature/gaussian/index.md");
const catalogue=topic("Surface catalogue","Parameterized reference surfaces provide documented charts and independent curvature expressions.","The Atlas sampling result is not global certification of an arbitrary surface.","catalogue/index.md");
export function architectureTheoryTopics(capability:ArchitectureCapability): readonly ArchitectureTheoryTopic[]{
  if(capability.module!=="surface")return [];
  if(capability.id.includes("curvature")||capability.id.includes("fundamental")||capability.id.includes("metric"))return [regularity,metric,second,curvature,catalogue];
  return [regularity,metric,catalogue];
}
export function atlasArchitectureSelection():ArchitectureSelection {
  const target=ARCHITECTURE_PROJECTION.entries.find(e=>e.id==="surface.curvature.gaussian");
  if(!target)throw new TypeError("Gaussian curvature capability is not registered.");
  return {node:"mathematical-kernel",module:target.module,family:target.category,capability:target.id};
}
/** Validated bounded parameters only. No external link code or arbitrary URL can become an Atlas recipe. */
export function parseArchitectureAtlasRequest(value:unknown):AtlasSurfaceReference|null {
  try {
    if(!value||typeof value!=="object")return null;
    const r=value as AtlasSurfaceReference;
    if(r.version!==1||!r.parameters||typeof r.parameters!=="object")return null;
    return createAtlasReference(r.surfaceId,r.parameters,r.point,r.metric);
  }catch{return null;}
}
export const architectureAtlasPublicLink=MATHEMATICAL_SURFACE_ATLAS_URL;
export function architectureAtlasLaunchLink(reference:AtlasSurfaceReference):string{
  return atlasReferenceUrl(reference);
}
export function architectureAtlasCapabilityLink(reference:AtlasSurfaceReference):string{
  // Existing Atlas launch query and architecture selection use distinct namespaces.
  return architectureLink(atlasReferenceUrl(reference),atlasArchitectureSelection());
}
