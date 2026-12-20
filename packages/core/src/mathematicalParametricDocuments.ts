import type { CurveDocument } from "./curveDocument";
import type { SurfaceDocument, SurfaceDocumentSource } from "./surfaceDocument";
import { prepareMathExpressionWithPortableAst } from "./mathematicalLegacyBridge";
import { prepareMathematicalParametricMap, type ParametricAxis, type ParametricDifferentialPlan, type ParametricSource } from "./mathematicalParametricDifferential";
import type { MathematicalAst } from "./mathematicalAst";

export type ParametricDocumentDifferential =
  | Readonly<{status:"ready";plan:ParametricDifferentialPlan}>
  | Readonly<{status:"unsupported"|"invalid";reason:string}>;
const unsupported=(reason:string):ParametricDocumentDifferential=>({status:"unsupported",reason});
const invalid=(reason:string):ParametricDocumentDifferential=>({status:"invalid",reason});
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
function prepare(axes:readonly ParametricAxis[], expressions:readonly (string|undefined)[], source:ParametricSource,
  profile:"graph"|"real"="real",bindings:Record<string,number>={}):ParametricDocumentDifferential{
  const components:MathematicalAst[]=[];
  for(const expression of expressions){
    if(typeof expression!=="string"||!expression.trim())return unsupported("A direct coordinate expression is missing.");
    const bridge=prepareMathExpressionWithPortableAst(expression,profile,[...axes.map(a=>a.id),...Object.keys(bindings)],true);
    if(!bridge.portable)return unsupported(bridge.reason??"Coordinate expression is not in the portable Real dialect.");
    components.push(bridge.portable.ast);
  }
  try{return {status:"ready",plan:prepareMathematicalParametricMap({axes,components,source,bindings})};}
  catch(e){return invalid(e instanceof Error?e.message:"Invalid parametric map.");}
}
const axis=(id:string,v:Record<string,unknown>):ParametricAxis|undefined=>
  typeof v.min==="number"&&typeof v.max==="number"&&
    (v.includeMin===undefined||typeof v.includeMin==="boolean")&&
    (v.includeMax===undefined||typeof v.includeMax==="boolean")&&(v.periodic===undefined||typeof v.periodic==="boolean")?
    {id,min:v.min,max:v.max,includeMin:v.includeMin??true,includeMax:v.includeMax??true,periodic:v.periodic??false}:undefined;

/** Read-only projection. The original Real expression dialect and parameter scope are retained. */
export function prepareCurveDocumentDifferential(document:CurveDocument):ParametricDocumentDifferential{
  const s=document.source;
  if((s.representation!=="parametric"&&s.representation!=="explicit")||s.definition.settings?.recipe!==undefined)
    return unsupported("Only direct expression-backed explicit or parametric Curves are supported.");
  if(s.units.angle!=="rad")return unsupported("Degree-angle sources require an explicit conversion policy.");
  const a=axis(s.domain.parameter,{...s.domain,
    includeMin:s.definition.settings?.includeMin,includeMax:s.definition.settings?.includeMax}),e=s.definition.expressions;
  if(!a)return invalid("Invalid Curve parameter domain.");
  const graph=s.definition.familyId.startsWith("graph2d.");
  const bindings:Record<string,number>=Object.create(null);
  if(graph&&Array.isArray(s.dependencies))for(const item of s.dependencies){
    if(!record(item)||item.kind!=="parameter"||typeof item.name!=="string"||typeof item.value!=="number"||
      item.name===a.id||item.name in bindings)return invalid("Invalid Graph parameter binding.");
    bindings[item.name]=item.value;
  }
  const coordinates=s.representation==="explicit"?[a.id,e?.y??e?.formula]:s.dimension===2?[e?.x,e?.y??e?.formula]:[e?.x,e?.y??e?.formula,e?.z??"0"];
  return prepare([a],coordinates,{kind:"curve-document",id:document.identity.id,revision:document.identity.revision,structuralHash:document.identity.structuralHash},graph?"graph":"real",bindings);
}
/** Inspect recorded formulas, never infer mathematical symbols from unrelated evaluator settings. */
export function prepareSurfaceDefinitionDifferential(s:SurfaceDocumentSource,source:ParametricSource):ParametricDocumentDifferential{
  if(s.representation!=="parametric"||s.definition.sourceIds?.length||s.definition.meshId||s.branchPolicy!==null)
    return unsupported("Only direct expression-backed parametric Surfaces are supported.");
  if(!record(s.units)||s.units.angle!=="rad")return unsupported("Degree-angle or unspecified angle conventions are not supported.");
  const d=s.domain;
  if(!record(d)||d.kind!=="parameter"||!record(d.u)||!record(d.v))return invalid("Invalid Surface parameter domain.");
  const u=axis("u",d.u),v=axis("v",d.v),e=s.definition.expressions;
  if(!u||!v)return invalid("Invalid Surface parameter axis.");
  return prepare([u,v],[e?.x,e?.y,e?.z],source);
}
export function prepareSurfaceDocumentDifferential(document:SurfaceDocument):ParametricDocumentDifferential{
  return prepareSurfaceDefinitionDifferential(document.source,{kind:"surface-document",id:document.identity.id,revision:document.identity.revision,structuralHash:document.identity.structuralHash});
}

/** Prepare the two chart coordinates independently of the surface embedding. */
export function prepareCurveChart(document:CurveDocument){
  const s=document.source,a=axis(s.domain.parameter,s.domain),e=s.definition.expressions;
  if(s.representation!=="curve-on-surface"||!a||s.units.angle!=="rad")return unsupported("No direct radian chart curve.");
  return prepare([a],[e?.u,e?.v],{kind:"curve-document",id:document.identity.id,
    revision:document.identity.revision,structuralHash:document.identity.structuralHash});
}
