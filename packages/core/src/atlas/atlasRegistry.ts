import {atlasNumber,bindAtlasExpression} from "./atlasExpression";
import {atlasCurveSeed,atlasSurfaceSeed,atlasCurveSourceSeed,atlasSurfaceSourceSeed} from "./atlasData.generated";
export type AtlasSourceLink=Readonly<{id:number;language:"en"|"fr";name:string;url:string;status:string;atlasIds:readonly string[]}>;
export type AtlasMode="curve"|"surface";
export type AtlasKind="explicit"|"parametric"|"polar"|"implicit"|"height";
export type AtlasParameter=Readonly<{type:"real"|"integer";default:number;constraint:string}>;
export type AtlasInterval=Readonly<{min:string;max:string;includeMin:boolean;includeMax:boolean;periodic?:boolean}>;
export type AtlasRepresentation=Readonly<{kind:AtlasKind;expressions:Readonly<Record<string,string>>;latex:string;plotIntervals?:readonly AtlasInterval[];
  plotDomain?:Readonly<Record<string,AtlasInterval>>;plotWindow?:readonly number[];plotBox?:readonly number[];relationToCanonical?:string;
  constraints?:readonly string[];seams?:readonly unknown[];excludeWhen?:string;dynamicBreakpoints?:unknown}>;
export type AtlasEntry=Readonly<{id:string;name:string;category:string;parameters:Readonly<Record<string,AtlasParameter>>;
  representations:readonly AtlasRepresentation[];canonicalRepresentation:number;domainNotes:string;geometryNotes:string;topologyNotes?:string;
  closure?:string;requiresCapabilities:readonly string[];presets:readonly Readonly<{name:string;values:Readonly<Record<string,number>>}>[];
  source:Readonly<{url:string;indexLinkId:number;relationship:string;formulaReferences?:readonly string[]}>;existingNativeAtlasId?:string;relatedIds:readonly string[];
  verification:Readonly<{status:string;math3dRuntimeQualified:boolean;scenarioCount:number}>}>;
type Rule=(value:number,p:Readonly<Record<string,number>>)=>boolean;
const own=(x:object,k:string)=>Object.hasOwn(x,k);
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const text=(v:unknown,max=2048):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=max;
const secureUrl=(v:unknown):v is string=>{
  if(!text(v,1000))return false;
  try {const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}
};
const safeId=(v:unknown):v is string=>text(v,65)&&/^[a-z][a-z0-9-]*$/.test(v);
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=1e6;
const fail=(msg:string):never=>{throw new TypeError("Atlas registry: "+msg);};
const rules:Readonly<Record<string,Rule>>=Object.freeze({
  "positive":v=>v>0,"nonnegative":v=>v>=0,"any real":()=>true,"nonzero":v=>v!==0,"any real, nonzero":v=>v!==0,
  "-1 or 1":v=>v===-1||v===1,"integer >=1":v=>Number.isSafeInteger(v)&&v>=1,"integer >= 1":v=>Number.isSafeInteger(v)&&v>=1,
  "integer >=3":v=>Number.isSafeInteger(v)&&v>=3,"n>0":v=>v>0,"p>0":v=>v>0,
  "R>r>0":(_,p)=>p.R!>p.r!&&p.r!>0,"0<r<R":(_,p)=>p.R!>p.r!&&p.r!>0,
  "0<R<r":(_,p)=>p.r!>p.R!&&p.R!>0,"r>R>0":(_,p)=>p.r!>p.R!&&p.R!>0,
  "R>w>0":(_,p)=>p.R!>p.w!&&p.w!>0,"0<w<R":(_,p)=>p.R!>p.w!&&p.w!>0,
  "R>2":v=>v>2,"R+d>0":(_,p)=>p.R!+p.d!>0,
  "a>8*abs(b)":(_,p)=>p.a!>8*Math.abs(p.b!),"abs(b)<a/8":(_,p)=>Math.abs(p.b!)<p.a!/8,
  "c>a*(1+w)":(_,p)=>p.c!>p.a!*(1+p.w!),
  "b!=c":(v,p)=>v>0&&v!==p.c,"a>b>0":(_,p)=>p.a!>p.b!&&p.b!>0,"0<b<a":(_,p)=>p.b!>0&&p.a!>p.b!,
  "d>R+r":(_,p)=>p.d!>p.R!+p.r!,
});
export function atlasParameters(entry:AtlasEntry,values:Readonly<Record<string,number>>={}):Readonly<Record<string,number>>{
  if(!record(values)||Object.keys(values).some(k=>!own(entry.parameters,k)))fail("Unknown parameter.");
  const p=Object.freeze(Object.fromEntries(Object.entries(entry.parameters).map(([k,s])=>[k,own(values,k)?values[k]!:s.default])));
  for(const [k,s] of Object.entries(entry.parameters)){
    const v=p[k];const rule=rules[s.constraint];
    if(!finite(v)||(s.type==="integer"&&!Number.isSafeInteger(v))||!own(rules,s.constraint)||!rule!(v,p))fail(`Invalid parameter ${k}: ${s.constraint}.`);
  }
  return p;
}
const isInterval=(x:unknown):x is AtlasInterval=>record(x)&&text(x.min,256)&&text(x.max,256)&&typeof x.includeMin==="boolean"&&typeof x.includeMax==="boolean"&&(x.periodic===undefined||typeof x.periodic==="boolean");
const deepFreeze=<T>(v:T):T=>{if(v&&typeof v==="object"&&!Object.isFrozen(v)){for(const child of Object.values(v))deepFreeze(child);Object.freeze(v);}return v;};
/** Validate the bounded bundled interchange record. Invalid formulas are retained only as reference records when the native parser cannot support them. */
export function createAtlasRegistry(mode:AtlasMode,input:unknown,sourceInput:unknown=[]){
  if(!Array.isArray(input)||input.length>1024)fail("Invalid catalogue length.");
  const entries:AtlasEntry[]=[];
  for(const raw of input as unknown[]){
    if(!record(raw)||!safeId(raw.id)||!text(raw.name,160)||!text(raw.category,64)||!record(raw.parameters)||
      Object.keys(raw.parameters).length>16||!Array.isArray(raw.representations)||!raw.representations.length||raw.representations.length>8||
      !Number.isInteger(raw.canonicalRepresentation)||Number(raw.canonicalRepresentation)<0||Number(raw.canonicalRepresentation)>=raw.representations.length||
      !text(raw.domainNotes)||!text(raw.geometryNotes)||!Array.isArray(raw.requiresCapabilities)||!raw.requiresCapabilities.every(x=>text(x,80))||
      !Array.isArray(raw.presets)||!record(raw.source)||!secureUrl(raw.source.url)||
      (raw.source.formulaReferences!==undefined&&(!Array.isArray(raw.source.formulaReferences)||raw.source.formulaReferences.length>8||!raw.source.formulaReferences.every(secureUrl)))||
      !text(raw.source.relationship)||!Number.isInteger(raw.source.indexLinkId)||
      !record(raw.verification)||!text(raw.verification.status,64)||raw.verification.math3dRuntimeQualified!==false||
      !Number.isInteger(raw.verification.scenarioCount))fail("Malformed catalogue entry.");
    const obj=raw as Record<string,any>;
    for(const [key,p] of Object.entries(obj.parameters)) {
      if(!/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(key)||!record(p)||!["real","integer"].includes(String(p.type))||
      !finite(p.default)||!text(p.constraint,80)||!own(rules,p.constraint))fail("Malformed or unsupported parameter constraint.");
    }
    for(const rep of obj.representations){
      const allowed=mode==="curve"?["explicit","parametric","polar","implicit"]:["height","parametric","implicit"];
      if(!record(rep)||!allowed.includes(String(rep.kind))||!record(rep.expressions)||!text(rep.latex,4096))fail("Malformed representation.");
      const kind=String(rep.kind);
      const expKeys=kind==="implicit"?["F"]:kind==="explicit"?["y"]:kind==="polar"?["r"]:kind==="height"?["z"]:mode==="curve"?["x","y"]:["x","y","z"];
      if(Object.keys(rep.expressions).length!==expKeys.length||expKeys.some(k=>!text(rep.expressions[k],2048)))fail("Missing coordinate expression.");
      if(mode==="curve"&&kind!=="implicit"&&(!Array.isArray(rep.plotIntervals)||!rep.plotIntervals.length||rep.plotIntervals.length>6||!rep.plotIntervals.every(isInterval)))fail("Invalid curve intervals.");
      if(mode==="surface"&&kind!=="implicit"&&(!record(rep.plotDomain)||!(kind==="height"?["x","y"]:["u","v"]).every(k=>isInterval(rep.plotDomain![k]))))fail("Invalid surface chart.");
      if(kind==="implicit"){const box=mode==="curve"?rep.plotWindow:rep.plotBox;if(!Array.isArray(box)||box.length!==(mode==="curve"?4:6)||!box.every(finite)||box.some((n,i)=>i%2===0&&n>=box[i+1]!))fail("Invalid implicit box.");}
    }
    if(!obj.presets.every((p:unknown)=>record(p)&&text(p.name,100)&&record(p.values)&&Object.values(p.values).every(finite)))fail("Invalid presets.");
    if(!Array.isArray(obj.relatedIds)||!obj.relatedIds.every(safeId))fail("Invalid related IDs.");
    const entry=deepFreeze(JSON.parse(JSON.stringify(obj))) as AtlasEntry;
    atlasParameters(entry);for(const preset of entry.presets)atlasParameters(entry,preset.values);
    entries.push(entry);
  }
  const ids=new Set(entries.map(e=>e.id));if(ids.size!==entries.length||entries.some(e=>e.relatedIds.some(id=>!ids.has(id))))fail("Duplicate or unknown related ID.");
  const sorted=Object.freeze(entries.sort((a,b)=>a.name.localeCompare(b.name,"en")));
  if(!Array.isArray(sourceInput)||sourceInput.length>1024)throw new TypeError("Invalid source index.");
  const sourceKeys=new Set<string>();
  const sourceLinks=Object.freeze(sourceInput.map((link:unknown)=>{
    if(!record(link)||!Number.isSafeInteger(link.id)||!["en","fr"].includes(String(link.language))||
      !text(link.name,500)||!text(link.url,1000)||!text(link.status,80)||!Array.isArray(link.atlasIds)||
      !link.atlasIds.every(id=>typeof id==="string"&&ids.has(id)))throw new TypeError("Malformed source index link.");
    const url=new URL(link.url as string);
    if(url.protocol!=="https:"||url.username||url.password)fail("Unsupported source index URL.");
    const key=link.language+":"+link.id;
    if(sourceKeys.has(key))fail("Duplicate source index ID.");sourceKeys.add(key);
    return deepFreeze(link) as AtlasSourceLink;
  }).sort((a,b)=>a.name.localeCompare(b.name,"en")));
  const aliases=new Map<string,string[]>();
  for(const link of sourceLinks)for(const id of link.atlasIds)aliases.set(id,[...(aliases.get(id)??[]),link.name]);
  return Object.freeze({mode,entries:sorted,sourceLinks,get:(id:string)=>sorted.find(e=>e.id===id),
    filter:(query="",category="All")=>sorted.filter(e=>(category==="All"||e.category===category)&&query.trim().toLowerCase().split(/\s+/).every(w=>[e.id,e.name,e.category,e.geometryNotes,...(aliases.get(e.id)??[]),...e.representations.flatMap(r=>Object.values(r.expressions))].join(" ").toLowerCase().includes(w)))});
}
export const curveAtlasRegistry=createAtlasRegistry("curve",atlasCurveSeed,atlasCurveSourceSeed);
export const surfaceAtlasRegistry=createAtlasRegistry("surface",atlasSurfaceSeed,atlasSurfaceSourceSeed);

export type AtlasResolvedInterval=Readonly<{min:number;max:number;includeMin:boolean;includeMax:boolean;periodic?:boolean}>;
export function resolvedAtlasInterval(interval:AtlasInterval,params:Readonly<Record<string,number>>):AtlasResolvedInterval{
  const min=atlasNumber(interval.min,params),max=atlasNumber(interval.max,params);
  if(!(max>min)||max-min<1e-10)fail("Empty display interval.");
  return {min,max,includeMin:interval.includeMin,includeMax:interval.includeMax,...(interval.periodic!==undefined?{periodic:interval.periodic}:{})};
}
/** Split the focus-conic analytic denominator zeros, including endpoints, before native plot creation. */
export function resolveCurveIntervals(entry:AtlasEntry,rep:AtlasRepresentation,p:Readonly<Record<string,number>>):readonly AtlasResolvedInterval[]{
  const intervals=(rep.plotIntervals??[]).map(i=>resolvedAtlasInterval(i,p));
  if(!rep.dynamicBreakpoints)return intervals;
  if(entry.id!=="focus-conic"||rep.kind!=="polar")fail("Unimplemented dynamic domain rule.");
  const e=p.e!;if(e<1)return intervals;
  const root=Math.acos(-1/e),period=2*Math.PI;
  return intervals.flatMap(interval=>{
    const cuts:number[]=[];
    for(const base of [-root,root]){
      for(let k=Math.ceil((interval.min-base-1e-10)/period);k<=Math.floor((interval.max-base+1e-10)/period);k++){
        const t=base+k*period;if(!cuts.some(v=>Math.abs(v-t)<1e-10))cuts.push(t);
        if(cuts.length>20)fail("Too many dynamic breaks.");
      }
    }
    cuts.sort((a,b)=>a-b);
    const inner=cuts.filter(x=>x>interval.min+1e-10&&x<interval.max-1e-10);
    const nodes=[interval.min,...inner,interval.max];
    return nodes.slice(0,-1).map((min,i)=>({min,max:nodes[i+1]!,includeMin:i===0&&interval.includeMin&&!cuts.some(v=>Math.abs(v-min)<1e-10),
      includeMax:i===nodes.length-2&&interval.includeMax&&!cuts.some(v=>Math.abs(v-nodes[i+1]!)<1e-10)}));
  });
}
export type AtlasAvailability=Readonly<{available:true}|{available:false;reason:string}>;
export const atlasUnavailable=(reason:string):AtlasAvailability=>({available:false,reason});
const allowedCurveCapabilities=new Set(["implicit-contouring","editable-control-points","abs","sign","real-power","signed-radius","Mod","sinc-removable-limit","rational-basis","domain-filter","dynamic-domain-splitting","native-special-functions"]);
const allowedSurfaceCapabilities=new Set(["editable-control-points","boundary-curve-editor","native-special-functions"]);
export function checkAtlasRepresentation(mode:AtlasMode,e:AtlasEntry,rep:AtlasRepresentation,p:Readonly<Record<string,number>>):AtlasAvailability{
  try {
    atlasParameters(e,p);
    if(rep.kind==="implicit"&&(rep.relationToCanonical==="algebraic_consequence"||rep.constraints?.length))return atlasUnavailable("Algebraic consequence may include extra points; filtered implicit rendering is not enabled.");
    if(mode==="surface"&&rep.kind==="implicit")return atlasUnavailable("Implicit Surface editor and topology qualification are separate; reference only.");
    const unsupported=e.requiresCapabilities.filter(c=>!(mode==="curve"?allowedCurveCapabilities:allowedSurfaceCapabilities).has(c));
    if(unsupported.length)return atlasUnavailable("Requires "+unsupported.join(", ")+".");
    if(mode==="surface"&&rep.seams?.length)return atlasUnavailable("Twisted/identified seam not yet supported by open Surface editor.");
    const vars=mode==="surface"?(rep.kind==="height"?["x","y"]:["u","v"]):rep.kind==="implicit"?["x","y"]:rep.kind==="parametric"?["t"]:rep.kind==="polar"?["theta"]:["x"];
    for(const exp of Object.values(rep.expressions))bindAtlasExpression(exp,p,vars,mode==="surface"?"surface":"graph",mode==="surface"&&rep.kind==="height"?{x:"u",y:"v"}:{});
    if(mode==="curve"&&rep.kind!=="implicit")resolveCurveIntervals(e,rep,p);
    if(mode==="surface"&&rep.plotDomain)for(const axis of Object.values(rep.plotDomain))resolvedAtlasInterval(axis,p);
    return {available:true};
  }catch(error){return atlasUnavailable(error instanceof Error?error.message:"Native formula import failed.");}
}
