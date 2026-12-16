import {parseGraph2DExpression,formatGraph2DExpressionAst,evaluateGraph2DExpression,type Graph2DExpressionAst} from "../graph2dExpression";
import {differentiateGraph2DExpression} from "../graph2dDerivatives";
import {createGraph2DDocument,type Graph2DDomain,type Graph2DGraphObject} from "../graph2dDocument";
import {createGraph2DPreset} from "../graph2dPresets";
import {createSurfaceDocument,normalizeSurfaceDocument,type SurfaceDocument} from "../surfaceDocument";
import {prepareMathExpressionWithPortableAst} from "../mathematicalLegacyBridge";
import {createCurveAtlasPreset} from "./atlasDocuments";
import {atlasParameters,curveAtlasRegistry} from "./atlasRegistry";
import type {CanonicalJsonValue} from "../documentIdentity";

export type CurveConstruction =
  | {kind:"translate";vector:readonly [number,number]}
  | {kind:"rotate";angle:number}
  | {kind:"scale";factor:number}
  | {kind:"invert";center:readonly [number,number];radius:number}
  | {kind:"pedal"|"orthotomic";center:readonly [number,number]}
  | {kind:"offset";distance:number}
  | {kind:"evolute"};
export type SurfaceConstruction =
  | {kind:"translate";vector:readonly [number,number,number]}
  | {kind:"scale";factor:number}
  | {kind:"invert";center:readonly [number,number,number];radius:number}
  | {kind:"pedal";center:readonly [number,number,number]}
  | {kind:"offset";distance:number};
type Operation=CurveConstruction|SurfaceConstruction;
const fail=(reason:string):never=>{throw new TypeError("Native construction: "+reason);};
const finite=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n)&&Math.abs(n)<=1e8;
const num=(n:number)=>{if(!finite(n))fail("Nonfinite or out-of-range argument.");return "("+n+")";};
const ast=(formula:string,vars:readonly string[])=>{
  const parsed=parseGraph2DExpression(formula,vars);
  if(!parsed.ok)return fail(parsed.diagnostics[0]?.message??"Expression parse failed.");
  return parsed.ast;
};
const canonical=(formula:string,vars:readonly string[])=>formatGraph2DExpressionAst(ast(formula,vars));
const d=(formula:string,vars:readonly string[],variable:string,order:1|2=1)=>{
  const result=differentiateGraph2DExpression(ast(formula,vars),order,variable);
  if(!result.ok)return fail("Derivative unavailable: "+result.reason);
  return formatGraph2DExpressionAst(result.ast);
};
const add=(a:string,b:string)=>"("+a+"+"+b+")",sub=(a:string,b:string)=>"("+a+"-"+b+")",
  mul=(a:string,b:string)=>"("+a+"*"+b+")",div=(a:string,b:string)=>"("+a+"/"+b+")",
  sq=(a:string)=>"("+a+"^2)",neg=(a:string)=>"(-"+a+")";
const dot=(a:readonly string[],b:readonly string[])=>a.map((x,i)=>mul(x,b[i]!)).reduce(add);
const squared=(a:readonly string[])=>a.map(sq).reduce(add);
const vector=(values:readonly number[],dimension:number)=>{
  if(!Array.isArray(values)||values.length!==dimension||!values.every(finite))return fail("Invalid vector.");
  return values.map(num);
};
const domain=(a:Graph2DDomain)=>{
  if(!a||!finite(a.min)||!finite(a.max)||a.min>=a.max||typeof a.includeMin!=="boolean"||typeof a.includeMax!=="boolean")fail("Invalid bounded domain.");
  return {...a};
};
const grid=(a:Graph2DDomain,n:number)=>Array.from({length:n},(_,i)=>a.min+(a.max-a.min)*((i===0&&!a.includeMin) ? .0001:(i===n-1&&!a.includeMax) ? .9999:i/(n-1)));
const checkFinite=(tree:Graph2DExpressionAst,scope:Readonly<Record<string,number>>)=>{
  const v=evaluateGraph2DExpression(tree,scope);
  if(!v.ok||!Number.isFinite(v.value))return fail("Undefined construction at sampled point.");
  return v.value;
};
type Geometry={coordinates:string[];denominators:string[];};
function transform(p:string[],op:Operation,vars:readonly string[]):Geometry{
  const result=(coordinates:string[],denominators:string[]=[]):Geometry=>({coordinates,denominators});
  if(op.kind==="translate"){const v=vector(op.vector,p.length);return result(p.map((x,i)=>add(x,v[i]!)));}
  if(op.kind==="scale"){const k=num(op.factor);if(op.factor===0)fail("Zero scale.");return result(p.map(x=>mul(x,k)));}
  if(op.kind==="rotate"){
    if(p.length!==2)fail("Planar rotation requires a curve.");
    const a=num(op.angle),s="sin("+a+")",c="cos("+a+")";
    return result([sub(mul(p[0]!,c),mul(p[1]!,s)),add(mul(p[0]!,s),mul(p[1]!,c))]);
  }
  if(op.kind==="invert"){
    const o=vector(op.center,p.length);if(!(op.radius>0))fail("Inversion radius must be positive.");
    const q=p.map((x,i)=>sub(x,o[i]!)),q2=squared(q),r2=sq(num(op.radius));
    return result(q.map((x,i)=>add(o[i]!,div(mul(r2,x),q2))),[q2]);
  }
  const tangent=p.map(x=>d(x,vars,vars[0]!));
  if(p.length===2){
    const [dx,dy]=tangent as [string,string],speed2=squared(tangent),n=[neg(dy),dx];
    if(op.kind==="offset"){const k=div(num(op.distance),"sqrt("+speed2+")");return result(p.map((x,i)=>add(x,mul(k,n[i]!))),[speed2]);}
    if(op.kind==="evolute"){
      const [ddx,ddy]=p.map(x=>d(x,vars,vars[0]!,2)),cross=sub(mul(dx,ddy!),mul(dy,ddx!));
      return result(p.map((x,i)=>add(x,mul(div(speed2,cross),n[i]!))),[speed2,cross]);
    }
    if(op.kind==="pedal"||op.kind==="orthotomic"){
      const o=vector(op.center,2),q=p.map((x,i)=>sub(x,o[i]!)),factor=div(dot(q,tangent),speed2);
      const foot=p.map((x,i)=>sub(x,mul(factor,tangent[i]!)));
      return result(op.kind==="pedal"?foot:foot.map((x,i)=>sub(mul("2",x),o[i]!)),[speed2]);
    }
  }else if(p.length===3){
    const [a,b,c]=tangent as [string,string,string], [e,f,g]=p.map(x=>d(x,vars,vars[1]!)) as [string,string,string];
    const n=[sub(mul(b,g),mul(c,f)),sub(mul(c,e),mul(a,g)),sub(mul(a,f),mul(b,e))],n2=squared(n);
    if(op.kind==="offset")return result(p.map((x,i)=>add(x,mul(div(num(op.distance),"sqrt("+n2+")"),n[i]!))),[n2]);
    if(op.kind==="pedal"){
      const o=vector(op.center,3),q=p.map((x,i)=>sub(x,o[i]!)),factor=div(dot(q,n),n2);
      return result(n.map((x,i)=>add(o[i]!,mul(factor,x))),[n2]);
    }
  }
  return fail("Unsupported operator.");
}
function qualify(p:string[],g:Geometry,vars:readonly string[],scopes:readonly Readonly<Record<string,number>>[]){
  const input=p.map(x=>ast(x,vars)),output=g.coordinates.map(x=>ast(x,vars)),denominators=g.denominators.map(x=>ast(x,vars));
  for(const scope of scopes){
    input.forEach(x=>checkFinite(x,scope));
    for(const tree of denominators)if(Math.abs(checkFinite(tree,scope))<=1e-12)fail("Degenerate denominator at sampled point; restrict the source domain.");
    output.forEach(x=>checkFinite(x,scope));
  }
  return output.map(formatGraph2DExpressionAst);
}
export type ParametricCurveInput=Readonly<{x:string;y:string;intervals:readonly Graph2DDomain[]}>;
/** Arbitrary bounded real parametric curves. Sampling is a preflight, not a proof of regularity. */
export function constructNativeCurve(input:ParametricCurveInput,op:CurveConstruction){
  const vars=["t"],p=[canonical(input.x,vars),canonical(input.y,vars)];
  if(!Array.isArray(input.intervals)||!input.intervals.length||input.intervals.length>6)fail("Expected one to six intervals.");
  const intervals=input.intervals.map(domain),g=transform(p,op,vars);
  const scopes=intervals.flatMap(a=>grid(a,65).map(t=>({t})));
  const [x,y]=qualify(p,g,vars,scopes);
  return {x:x!,y:y!,intervals,preflight:{samples:scopes.length,method:"native-ast-pointwise" as const,globalRegularity:false as const}};
}
export function createConstructedCurveAtlasPreset(id:string,values:Readonly<Record<string,number>>,index:number,op:CurveConstruction){
  const original=createCurveAtlasPreset(id,values,index),parameters=atlasParameters(curveAtlasRegistry.get(id)!,values),objects:Graph2DGraphObject[]=[];
  for(const obj of original.template.source.objects){
    let x:string,y:string;
    const rename=(s:string,from:string)=>s.replace(new RegExp("\\b"+from+"\\b","g"),"t");
    if(obj.kind==="parametric"){x=obj.xExpression.source;y=obj.yExpression.source;}
    else if(obj.kind==="explicit-cartesian"){x="t";y=rename(obj.expression.source,"x");}
    else if(obj.kind==="polar"){const r=rename(obj.rExpression.source,"theta");x=mul(r,"cos(t)");y=mul(r,"sin(t)");}
    else return fail("Implicit inputs have no selected parametric branch.");
    const g=constructNativeCurve({x,y,intervals:[obj.domain]},op);
    objects.push({id:obj.id,label:obj.label,kind:"parametric",domain:g.intervals[0]!,
      xExpression:{source:g.x,variable:"t",ast:ast(g.x,["t"])},yExpression:{source:g.y,variable:"t",ast:ast(g.y,["t"])}});
  }
  const title=(original.title+" · "+op.kind).slice(0,160);
  const template=createGraph2DDocument({title,source:{objects,variables:[],assumptions:[]},
    stableKey:["atlas-construction-v1",original.template.identity.structuralHash,op as unknown as CanonicalJsonValue]});
  return createGraph2DPreset({...original,id:("constructed-"+op.kind+"-"+id).slice(0,80),title,template,category:"Parametric",
    description:("Source: "+id+" representation "+index+"; parameters "+JSON.stringify(parameters)+"; operator "+JSON.stringify(op)+". Bounded sample preflight only.").slice(0,1200),
    tags:["curve-atlas","construction"],learningGoals:["Inspect the derived curve; source and result are independent."]});
}
function chartAxis(v:unknown):Graph2DDomain{
  if(!v||typeof v!=="object")return fail("Invalid chart.");
  const a=v as {min:number;max:number;periodic?:boolean};
  if(a.periodic)return fail("Welded chart seams are not supported.");
  return domain({min:a.min,max:a.max,includeMin:true,includeMax:true});
}
/** Bounded rectangular surface charts. Output remains an editable native parametric snapshot. */
export function constructNativeSurface(source:SurfaceDocument,op:SurfaceConstruction,instanceKey="reference"){
  const valid=normalizeSurfaceDocument(source);
  if(!valid.ok)return fail(valid.errors.join(" "));
  const s=valid.value.source,chart=s.domain as {kind:string;u:unknown;v:unknown};
  if(s.representation!=="parametric"||chart.kind!=="parameter")return fail("Expected a parametric chart.");
  const u=chartAxis(chart.u),v=chartAxis(chart.v),vars=["u","v"];
  const p=["x","y","z"].map(k=>canonical((s.definition.expressions?.[k]??"").replace(/\blog\(/g,"ln("),vars));
  const g=transform(p,op,vars),scopes=grid(u,13).flatMap(u=>grid(v,13).map(v=>({u,v})));
  const [x,y,z]=qualify(p,g,vars,scopes).map(formula=>{
    const f=formula.replace(/\bln\(/g,"log(");
    const bridge=prepareMathExpressionWithPortableAst(f,"real",vars,true);
    if(!bridge.legacy.ast||!bridge.portable)return fail("Derived expression exceeds native Surface editor support.");
    return f;
  });
  return createSurfaceDocument({stableKey:["surface-construction-v1",source.identity.structuralHash,op as unknown as CanonicalJsonValue,instanceKey],
    metadata:{title:(source.metadata.title+" · "+op.kind).slice(0,160)},
    source:{...s,definition:{familyId:"atlas.construction.v1."+op.kind,expressions:{x:x!,y:y!,z:z!}},
      orientation:{convention:"parameter-cross",sign:1,description:"Derived chart normal; no global orientation asserted."},
      parameters:{...s.parameters,construction:{operator:op as unknown as CanonicalJsonValue,sourceId:source.identity.id,
        sourceHash:source.identity.structuralHash,sourceExpressions:s.definition.expressions??{},sourceDomain:s.domain,
        preflightSamples:scopes.length,globalRegularity:false}},branchPolicy:null}});
}

/** Independently supplied generating curves in parameter u; v traverses the segment. */
export function constructNativeRuledSurface(first:readonly [string,string,string],second:readonly [string,string,string],uDomain:Graph2DDomain,instanceKey="reference"){
  const a=first.map(x=>canonical(x,["u"])),b=second.map(x=>canonical(x,["u"]));
  const coordinates=a.map((x,i)=>add(mul("(1-v)",x),mul("v",b[i]!)));
  return generatedChart("ruled",coordinates,uDomain,{min:0,max:1,includeMin:true,includeMax:true},{first:[...first],second:[...second]},instanceKey);
}
/** Rotate an arbitrary bounded radius/height profile about the z-axis. */
export function constructNativeRevolutionSurface(radius:string,height:string,uDomain:Graph2DDomain,instanceKey="reference"){
  const r=canonical(radius,["u"]),h=canonical(height,["u"]);
  return generatedChart("revolution",[mul(r,"cos(v)"),mul(r,"sin(v)"),h],uDomain,
    {min:0,max:2*Math.PI,includeMin:true,includeMax:true},{radius,height},instanceKey);
}
function generatedChart(kind:string,coordinates:string[],uInput:Graph2DDomain,vInput:Graph2DDomain,provenance:CanonicalJsonValue,instanceKey:string){
  const u=domain(uInput),v=domain(vInput);
  // The parametric editor has closed rectangular sampling; inset open source edges explicitly.
  const inset=(a:Graph2DDomain)=>({min:a.min+(a.includeMin?0:(a.max-a.min)*.0001),max:a.max-(a.includeMax?0:(a.max-a.min)*.0001),periodic:false});
  const ue=inset(u),ve=inset(v),vars=["u","v"];
  const scopes=grid({...ue,includeMin:true,includeMax:true},13).flatMap(u=>grid({...ve,includeMin:true,includeMax:true},13).map(v=>({u,v})));
  const [x,y,z]=qualify(coordinates,{coordinates,denominators:[]},vars,scopes).map(f=>{
    // Graph dialect log is base 10; maintain semantics rather than silently treating it as ln in the Surface editor.
    if(/\blog\(/.test(f))return fail("Use ln for natural log; base-10 profile logarithm is not supported by this editor adapter.");
    const formula=f.replace(/\bln\(/g,"log(");
    const bridge=prepareMathExpressionWithPortableAst(formula,"real",vars,true);
    if(!bridge.legacy.ast||!bridge.portable)return fail("Generated chart expression unsupported by Surface editor.");
    return formula;
  });
  return createSurfaceDocument({stableKey:["surface-generated-v1",kind,provenance,u,v,instanceKey],
    metadata:{title:kind==="ruled"?"Ruled surface":"Surface of revolution"},
    source:{representation:"parametric",domain:{kind:"parameter",u:ue,v:ve},units:{length:"unitless",angle:"rad"},
      orientation:{convention:"parameter-cross",sign:1},definition:{familyId:"atlas.construction.v1."+kind,expressions:{x:x!,y:y!,z:z!}},
      parameters:{construction:{operator:kind,source:provenance,originalDomain:{u,v},preflightSamples:scopes.length,globalRegularity:false}},branchPolicy:null}});
}
