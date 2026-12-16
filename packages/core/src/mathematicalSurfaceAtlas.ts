import {canonicalJsonStringify} from "./documentIdentity";
import {createSurfaceDocument,replaceSurfaceDocumentSource,type SurfaceDocument,type SurfaceDocumentSource} from "./surfaceDocument";
import {prepareSurfaceDocumentDifferential} from "./mathematicalParametricDocuments";
import type {ParametricDifferentialResult} from "./mathematicalParametricDifferential";
import {computeMathematicalSurfaceMetric,type MathematicalSurfaceMetricResult} from "./mathematicalSurfaceMetric";
import {computeMathematicalSurfaceCurvature,type MathematicalSurfaceCurvatureResult} from "./mathematicalSurfaceCurvature";
import {finite,scientificBudget,statusOf,type ScientificBudget,type ScientificControl} from "./mathematicalScientificSolverControl";

export const MATHEMATICAL_SURFACE_ATLAS_VERSION=1 as const;
export const MATHEMATICAL_SURFACE_ATLAS_URL="https://expert10000.github.io/math3d-surface-atlas/";
export const MATHEMATICAL_SURFACE_HANDBOOK_URL="https://expert10000.github.io/Math3D/surface-handbook/surfaces/catalogue/";
export const MATHEMATICAL_SURFACE_ATLAS_APP_URL="https://expert10000.github.io/Math3D/app/";
export const ATLAS_SURFACE_IDS=["torus","sphere","saddle","catenoid","cylinder","plane","cone"] as const;
export type AtlasSurfaceId=typeof ATLAS_SURFACE_IDS[number];
export const ATLAS_METRICS=["K","H","k1","k2","slope","gradient","height","spread","curvedness","area"] as const;
export type AtlasMetric=typeof ATLAS_METRICS[number];
export type AtlasPoint=readonly [number,number];
export type AtlasParameters=Readonly<Record<string,number>>;
export type AtlasSurfaceReference=Readonly<{version:1;surfaceId:AtlasSurfaceId;parameters:AtlasParameters;point?:AtlasPoint;metric?:AtlasMetric}>;
type Axis=Readonly<{min:number;max:number;periodic:boolean;label:string}>;
type Recipe=Readonly<{label:string;defaults:AtlasParameters;domain: (p:AtlasParameters)=>readonly [Axis,Axis];
  expressions:(p:AtlasParameters)=>Readonly<{x:string;y:string;z:string}>;orientation:1|-1;reference:(p:AtlasParameters,u:number,v:number)=>readonly [number,number]|null}>;
const ax=(min:number,max:number,periodic=false,label=""):Axis=>({min,max,periodic,label});
const tau=2*Math.PI,angular=()=>ax(0,tau,true,"u");
const numberText=(x:number)=>"("+String(x)+")";
const n=(p:AtlasParameters,k:string)=>numberText(p[k]!);
const presets:Readonly<Record<AtlasSurfaceId,Recipe>>={
  torus:{label:"Torus",defaults:{R:1.6,r:.68},domain:()=>[angular(),ax(0,tau,true,"v")],orientation:1,
    expressions:p=>({x:`(${n(p,"R")}+${n(p,"r")}*cos(v))*cos(u)`,y:`(${n(p,"R")}+${n(p,"r")}*cos(v))*sin(u)`,z:`${n(p,"r")}*sin(v)`}),
    reference:(p,_u,v)=>{const R=p.R!,r=p.r!,a=R+r*Math.cos(v);return [Math.cos(v)/(r*a),-(R+2*r*Math.cos(v))/(2*r*a)];}},
  sphere:{label:"Sphere",defaults:{R:1.24},domain:()=>[angular(),ax(-Math.PI/2,Math.PI/2,false,"v")],orientation:1,
    expressions:p=>({x:`${n(p,"R")}*cos(v)*cos(u)`,y:`${n(p,"R")}*cos(v)*sin(u)`,z:`${n(p,"R")}*sin(v)`}),
    reference:p=>[1/p.R!**2,-1/p.R!]},
  saddle:{label:"Hyperbolic paraboloid",defaults:{a:.42},domain:()=>[ax(-1.45,1.45,false,"u"),ax(-1.45,1.45,false,"v")],orientation:1,
    expressions:p=>({x:"u",y:"v",z:`${n(p,"a")}*(u^2-v^2)`}),
    reference:(p,u,v)=>{const a=p.a!,w=Math.hypot(1,2*a*u,2*a*v);return [-4*a*a/w**4,4*a**3*(v*v-u*u)/w**3];}},
  catenoid:{label:"Catenoid",defaults:{a:.73},domain:()=>[angular(),ax(-1.25,1.25,false,"v")],orientation:1,
    expressions:p=>({x:`${n(p,"a")}*cosh(v)*cos(u)`,y:`${n(p,"a")}*cosh(v)*sin(u)`,z:`${n(p,"a")}*v`}),
    reference:(p,_u,v)=>[-1/(p.a!**2*Math.cosh(v)**4),0]},
  cylinder:{label:"Cylinder",defaults:{R:1},domain:()=>[angular(),ax(-1.25,1.25,false,"v")],orientation:1,
    expressions:p=>({x:`${n(p,"R")}*cos(u)`,y:`${n(p,"R")}*sin(u)`,z:"v"}),
    reference:p=>[0,-1/(2*p.R!)]},
  plane:{label:"Inclined plane",defaults:{a:.4,b:-.25},domain:()=>[ax(-1.35,1.35,false,"u"),ax(-1.35,1.35,false,"v")],orientation:1,
    expressions:p=>({x:"u",y:"v",z:`${n(p,"a")}*u+${n(p,"b")}*v`}),reference:()=>[0,0]},
  cone:{label:"Cone",defaults:{m:1.85,r:1.28},domain:p=>[angular(),ax(0,p.r!,false,"v")],orientation:-1,
    expressions:p=>({x:"v*cos(u)",y:"v*sin(u)",z:`${n(p,"m")}*(${n(p,"r")}/2-v)`}),
    reference:(p,_u,v)=>v===0?null:[0,-p.m!/(2*v*Math.hypot(1,p.m!))]},
};
export const ATLAS_SURFACES=Object.freeze(ATLAS_SURFACE_IDS.map(id=>Object.freeze({id,label:presets[id].label,defaults:Object.freeze({...presets[id].defaults})})));
const metricId=(x:string):x is AtlasMetric=>(ATLAS_METRICS as readonly string[]).includes(x);
const surfaceId=(x:string):x is AtlasSurfaceId=>(ATLAS_SURFACE_IDS as readonly string[]).includes(x);
export function createAtlasReference(id:AtlasSurfaceId,parameters:AtlasParameters=presets[id].defaults,point?:AtlasPoint,metric?:AtlasMetric):AtlasSurfaceReference{
  if(!surfaceId(id))throw new TypeError("Unknown Atlas surface.");
  const recipe=presets[id],keys=Object.keys(recipe.defaults);
  if(!parameters||Object.keys(parameters).length!==keys.length||keys.some(k=>!Object.prototype.hasOwnProperty.call(parameters,k)||!finite(parameters[k])||Math.abs(parameters[k]!)>1000||
    id!=="plane"&&parameters[k]!<.001))throw new TypeError("Invalid Atlas parameters (bounded real values required).");
  if(id==="torus"&&parameters.R!-parameters.r!<.001)throw new TypeError("Ring torus requires R > r with a positive margin.");
  const domain=recipe.domain(parameters);
  if(point&&(!Array.isArray(point)||point.length!==2||point.some((v,i)=>!finite(v)||v<domain[i]!.min||v>domain[i]!.max)))throw new TypeError("Atlas point outside chart.");
  if(metric!==undefined&&!metricId(metric))throw new TypeError("Unsupported Atlas metric.");
  return Object.freeze({version:1,surfaceId:id,parameters:Object.freeze(Object.fromEntries(keys.map(k=>[k,parameters[k]!]))),
    ...(point?{point:Object.freeze([...point]) as AtlasPoint}:{}),...(metric?{metric}:{})});
}
/** All definitions are local allowlisted recipes. An external link never provides source expressions or executable code. */
export function atlasSurfaceReferenceFromSearch(search:string):AtlasSurfaceReference|null{
  const q=new URLSearchParams(search);
  if(!q.has("atlasVersion")&&!q.has("atlasSurface"))return null;
  if(search.length>4096||q.getAll("atlasVersion").length!==1||q.get("atlasVersion")!=="1"||q.getAll("atlasSurface").length!==1)throw new TypeError("Unsupported Atlas reference version.");
  const id=q.get("atlasSurface")??"";
  if(!surfaceId(id))throw new TypeError("Unknown Atlas surface.");
  const recipe=presets[id],keys=Object.keys(recipe.defaults),allowed=new Set(["atlasVersion","atlasSurface","atlasU","atlasV","atlasMetric",...keys.map(k=>"atlasP_"+k)]);
  q.forEach((_value,key)=>{if(key.startsWith("atlas")&&(!allowed.has(key)||q.getAll(key).length!==1))throw new TypeError("Unexpected or duplicate Atlas reference field.");});
  const numeric=(key:string)=>{const raw=q.get(key);if(raw===null||raw.trim()===""||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(raw))throw new TypeError("Invalid Atlas number.");return Number(raw);};
  const parameters=Object.fromEntries(keys.map(k=>[k,q.has("atlasP_"+k)?numeric("atlasP_"+k):recipe.defaults[k]!]));
  const point=q.has("atlasU")||q.has("atlasV")?[numeric("atlasU"),numeric("atlasV")] as const:undefined;
  const metric=q.get("atlasMetric")??undefined;
  if(metric!==undefined&&!metricId(metric))throw new TypeError("Unsupported Atlas metric.");
  return createAtlasReference(id,parameters,point,metric);
}
export function atlasReferenceUrl(reference:AtlasSurfaceReference):string{
  const r=createAtlasReference(reference.surfaceId,reference.parameters,reference.point,reference.metric);
  if(reference.version!==1)throw new TypeError("Unsupported Atlas reference version.");
  const url=new URL(MATHEMATICAL_SURFACE_ATLAS_APP_URL);url.searchParams.set("atlasVersion","1");url.searchParams.set("atlasSurface",r.surfaceId);
  for(const [k,v] of Object.entries(r.parameters))url.searchParams.set("atlasP_"+k,String(v));
  if(r.point){url.searchParams.set("atlasU",String(r.point[0]));url.searchParams.set("atlasV",String(r.point[1]));}
  if(r.metric)url.searchParams.set("atlasMetric",r.metric);
  return url.toString();
}
export function atlasSurfaceSource(reference:AtlasSurfaceReference):SurfaceDocumentSource{
  if(reference.version!==1)throw new TypeError("Unsupported Atlas reference version.");
  const r=createAtlasReference(reference.surfaceId,reference.parameters,reference.point,reference.metric),recipe=presets[r.surfaceId],[u,v]=recipe.domain(r.parameters);
  // Restored custom Surface editor represents an open chart; retain mathematical seam identification separately.
  return {representation:"parametric",domain:{kind:"parameter",u:{...u,periodic:false},v:{...v,periodic:false}},units:{length:"unitless",angle:"rad"},
    orientation:{convention:"parameter-cross",sign:recipe.orientation,description:"Atlas outward/upward normal"},
    definition:{familyId:"atlas.v1."+r.surfaceId,expressions:recipe.expressions(r.parameters)},
    parameters:{atlasVersion:1,atlasSurface:r.surfaceId,atlasParameters:r.parameters,atlasPeriodic:[u.periodic,v.periodic]},branchPolicy:null};
}
export function createAtlasSurfaceDocument(reference:AtlasSurfaceReference,instanceKey?:string):SurfaceDocument{
  const source=atlasSurfaceSource(reference);
  return createSurfaceDocument({source,stableKey:{atlasVersion:1,surface:reference.surfaceId,parameters:reference.parameters,instance:instanceKey??"reference"},
    metadata:{title:presets[reference.surfaceId].label+" (Surface Atlas)"}});
}
/** Parameter updates keep the instance identity. Only exact, unchanged recipe-backed sources can be updated. */
export function updateAtlasSurfaceDocument(document:SurfaceDocument,reference:AtlasSurfaceReference):SurfaceDocument{
  const previous=matchAtlasSurfaceDocument(document);
  if(previous.status!=="matched"||previous.reference.surfaceId!==reference.surfaceId)throw new TypeError("Atlas source no longer matches the reference.");
  return replaceSurfaceDocumentSource(document,atlasSurfaceSource(reference));
}
export type AtlasDocumentMatch={status:"matched"|"edited";reference:AtlasSurfaceReference}|{status:"unrelated"};
export function matchAtlasSurfaceDocument(document:SurfaceDocument):AtlasDocumentMatch{
  try{
    const p=document.source.parameters,id=p.atlasSurface;
    if(p.atlasVersion!==1||typeof id!=="string"||!surfaceId(id)||!p.atlasParameters)return {status:"unrelated"};
    const r=createAtlasReference(id,p.atlasParameters as AtlasParameters);
    return {status:canonicalJsonStringify(document.source)===canonicalJsonStringify(atlasSurfaceSource(r))?"matched":"edited",reference:r};
  }catch{return {status:"unrelated"};}
}

/** Independent analytic curvature reference for a validated Atlas recipe and chart point.
 * No numerical differential fallback; singular chart points are deliberately excluded.
 */
export function mathematicalAtlasReferenceCurvature(reference:AtlasSurfaceReference,point:AtlasPoint):Readonly<{K:number;H:number}>|null{
  if(reference.version!==1)throw new TypeError("Unsupported Atlas reference version.");
  const r=createAtlasReference(reference.surfaceId,reference.parameters,point);
  if(r.surfaceId==="sphere"&&Math.abs(point[1])===Math.PI/2||r.surfaceId==="cone"&&point[1]===0)return null;
  const pair=presets[r.surfaceId].reference(r.parameters,...point);
  return pair&&pair.every(finite)?{K:pair[0],H:pair[1]}:null;
}

export type AtlasSampleMask="valid"|"partial"|"chart-degenerate"|"singular"|"unqualified"|"not-evaluated";
export type AtlasSurfaceSample=Readonly<{point:AtlasPoint;mask:AtlasSampleMask;values:Readonly<Record<AtlasMetric,number|null>>;
  expected:Readonly<{K:number;H:number}>|null;errors:Readonly<{K:number;H:number}>|null;
  differential:ParametricDifferentialResult|null;metric:MathematicalSurfaceMetricResult|null;curvature:MathematicalSurfaceCurvatureResult|null}>;
const emptyValues=():Record<AtlasMetric,number|null>=>({K:null,H:null,k1:null,k2:null,slope:null,gradient:null,height:null,spread:null,curvedness:null,area:null});
const unavailable=(point:AtlasPoint,mask:AtlasSampleMask):AtlasSurfaceSample=>({point,mask,values:emptyValues(),expected:null,errors:null,differential:null,metric:null,curvature:null});
export type AtlasSurfaceGrid=Readonly<{schemaVersion:1;source:SurfaceDocument["identity"];reference:AtlasSurfaceReference;side:number;status:"completed"|"partial"|"limit"|"cancelled"|"invalid";reason:string;
  samples:readonly AtlasSurfaceSample[];evaluations:number;work:number;analytical:Readonly<{compared:number;maxK:number|null;maxH:number|null;rmseK:number|null;rmseH:number|null;consistent:boolean|null}>}>;
/** Sample actual D01/D02/D03 evidence; closed chart endpoints are duplicated, not welded. No analytical fallback on singular patches. */
export function sampleMathematicalSurfaceAtlas(document:SurfaceDocument,side=17,settings:ScientificBudget={},control:ScientificControl={}):AtlasSurfaceGrid{
  const match=matchAtlasSurfaceDocument(document);
  if(match.status!=="matched")throw new TypeError("Atlas comparison requires an unchanged reference source.");
  const reference=match.reference,recipe=presets[reference.surfaceId],samples:AtlasSurfaceSample[]=[];
  let meter:ReturnType<typeof scientificBudget>|undefined;
  const finish=(status:AtlasSurfaceGrid["status"],reason:string):AtlasSurfaceGrid=>{
    const errors=samples.flatMap(s=>s.errors?[s.errors]:[]),count=errors.length;
    return {schemaVersion:1,source:document.identity,reference,side,status,reason,samples,...(meter?.usage()??{evaluations:0,work:0}),
      analytical:{compared:count,maxK:count?Math.max(...errors.map(e=>Math.abs(e.K))):null,maxH:count?Math.max(...errors.map(e=>Math.abs(e.H))):null,
        rmseK:count?Math.hypot(...errors.map(e=>e.K))/Math.sqrt(count):null,rmseH:count?Math.hypot(...errors.map(e=>e.H))/Math.sqrt(count):null,
        consistent:count?samples.every(s=>!s.errors||Math.abs(s.errors.K)<=1e-8*Math.max(1,Math.abs(s.expected!.K))&&Math.abs(s.errors.H)<=1e-8*Math.max(1,Math.abs(s.expected!.H))):null}};
  };
  try{
    meter=scientificBudget(settings,control);
    if(!Number.isInteger(side)||side<3||side>31)return finish("invalid","atlas-grid-limit");
    const prepared=prepareSurfaceDocumentDifferential(document);
    if(prepared.status!=="ready")return finish("invalid",prepared.reason);
    const plan=prepared.plan,[u,v]=recipe.domain(reference.parameters);
    const sample=(a:Axis,i:number)=>i===0?a.min:i===side-1?a.max:a.min+(a.max-a.min)*i/(side-1);
    for(let i=0;i<side;i++)for(let j=0;j<side;j++)samples.push(unavailable([sample(u,i),sample(v,j)],"not-evaluated"));
    for(let i=0;i<samples.length;i++){
      meter.check();if(meter.remaining()<=256||meter.usage().evaluations>=meter.limits.maxEvaluations)return finish("limit","atlas-budget");
      const point=samples[i]!.point;meter.startEvaluation();
      const d=plan.evaluate(point,{method:"automatic",maxWork:meter.remaining()-256,maxEvaluations:1},control);meter.consume(d.work);
      if(d.status==="limit"||d.status==="cancelled")return finish(d.status,d.reason);
      meter.consume(256);
      samples[i]=atlasSample(reference,point,d);
    }
    return finish(samples.every(s=>s.mask==="valid")?"completed":"partial","atlas-sampled");
  }catch(e){const r=statusOf(e);return finish(r.status==="cancelled"?"cancelled":r.status==="limit"?"limit":"invalid",r.message);}
}
export function evaluateMathematicalAtlasPoint(document:SurfaceDocument,point:AtlasPoint,settings:ScientificBudget={},control:ScientificControl={}):AtlasSurfaceSample{
  const match=matchAtlasSurfaceDocument(document);
  if(match.status!=="matched")throw new TypeError("Atlas comparison requires an unchanged reference source.");
  createAtlasReference(match.reference.surfaceId,match.reference.parameters,point);
  const prepared=prepareSurfaceDocumentDifferential(document);
  if(prepared.status!=="ready")return unavailable(point,"unqualified");
  const d=prepared.plan.evaluate(point,{method:"automatic",...settings},control);
  return d.status==="limit"||d.status==="cancelled"?unavailable(point,"not-evaluated"):atlasSample(match.reference,point,d);
}
function atlasSample(reference:AtlasSurfaceReference,point:AtlasPoint,d:ParametricDifferentialResult):AtlasSurfaceSample{
  const recipe=presets[reference.surfaceId],metric=computeMathematicalSurfaceMetric(d,recipe.orientation),curvature=computeMathematicalSurfaceCurvature(metric),values=emptyValues();
  values.height=metric.position?.[2]??null;values.area=metric.areaElement;
  if(curvature.status==="value"||curvature.status==="partial"){
    values.K=curvature.K;values.H=curvature.H;values.k1=curvature.k1;values.k2=curvature.k2;
    if(curvature.k1!==null&&curvature.k2!==null){values.spread=curvature.k1-curvature.k2;values.curvedness=Math.hypot(curvature.k1,curvature.k2)/Math.SQRT2;}
  }
  if(metric.normal){const z=Math.min(1,Math.abs(metric.normal[2]));values.slope=Math.acos(z)*180/Math.PI;values.gradient=Math.hypot(metric.normal[0],metric.normal[1]);}
  const knownPole=reference.surfaceId==="sphere"&&Math.abs(point[1])===Math.PI/2,knownApex=reference.surfaceId==="cone"&&point[1]===0;
  if(knownPole||knownApex){for(const k of ATLAS_METRICS)if(k!=="height"&&k!=="area")values[k]=null;values.area=0;}
  const mask:AtlasSampleMask=knownPole?"chart-degenerate":knownApex?"singular":curvature.status==="value"&&ATLAS_METRICS.every(k=>values[k]!==null)?"valid":
    metric.regularity==="degenerate"?"chart-degenerate":curvature.status==="partial"?"partial":"unqualified";
  const expectedPair=mask==="valid"||mask==="partial"?recipe.reference(reference.parameters,...point):null;
  const expected=expectedPair&&expectedPair.every(finite)?{K:expectedPair[0],H:expectedPair[1]}:null;
  const errors=expected&&values.K!==null&&values.H!==null?{K:values.K-expected.K,H:values.H-expected.H}:null;
  return {point,mask,values,expected,errors,differential:d,metric,curvature};
}

