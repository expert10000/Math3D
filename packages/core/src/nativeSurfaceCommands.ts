import {heads,starts,constant,formula,items} from "./nativePlotSyntax";
import {prepareSurfaceDocumentDifferential} from "./mathematicalParametricDocuments";
import {computeMathematicalSurfaceMetric} from "./mathematicalSurfaceMetric";
import {computeMathematicalSurfaceCurvature} from "./mathematicalSurfaceCurvature";
import {createSurfaceDocument,type SurfaceDocument} from "./surfaceDocument";
import {createAtlasReference,createAtlasSurfaceDocument} from "./mathematicalSurfaceAtlas";

export type NativeSurfacePlot={kind:"Graphics3D";document:SurfaceDocument;source:string};
export type SurfaceCommandPoint=readonly [number,number];
export const surfaceExamples=[
  "ParametricPlot3D[{(3+Cos[v]) Cos[u],(3+Cos[v]) Sin[u],Sin[v]},{u,0,2 Pi},{v,0,2 Pi}]",
  "ParametricPlot3D[{Cosh[v] Cos[u],Cosh[v] Sin[u],v},{u,0,2 Pi},{v,-1.25,1.25}]",
  "ParametricPlot3D[{u,v,u*v},{u,0,1},{v,0,1}]",
  "Plot3D[Sin[x] Cos[y],{x,-Pi,Pi},{y,-Pi,Pi}]"
] as const;
function plot(tokens:string[],source:string):NativeSurfacePlot{
  const head=tokens[0];
  if(head!=="ParametricPlot3D"&&head!=="Plot3D")throw Error("Expected a surface plot.");
  const [coords,...ranges]=items(tokens.slice(1),"[",3);
  const names:string[]=[];
  const [u,v]=ranges.map((range,i)=>{
    const [variable,a,b]=items(range,"{",3),name=variable[0];
    if(variable.length!==1||!starts.test(name)||heads.has(name)||["Pi","E","I"].includes(name)||names.includes(name))
      throw Error("Use distinct parameter symbols.");
    names.push(name);
    const min=constant(a),max=constant(b);
    if(!(min<max)||!Number.isFinite(max-min))throw Error("Use increasing, finite parameter intervals.");
    return {min,max,label:i?"v":"u",periodic:false};
  });
  const [x,y,z]=head==="Plot3D"?["u","v",formula(coords,names)]:items(coords,"{",3).map(row=>formula(row,names));
  const document=createSurfaceDocument({source:{
    representation:"parametric",domain:{kind:"parameter",u,v},units:{length:"unitless",angle:"rad"},
    orientation:{convention:"parameter-cross",sign:1},definition:{familyId:"native.command.surface",expressions:{x,y,z}},
    parameters:{},branchPolicy:null
  },metadata:{title:head+" · Native",analysisSettings:{command:source}}});
  return {kind:"Graphics3D",document,source};
}

/** The same document evaluator is used by command plots and Atlas presets. */
export function prepareNativeSurface(document:SurfaceDocument){
  const prepared=prepareSurfaceDocumentDifferential(document);
  if(prepared.status!=="ready")throw Error(prepared.reason);
  const orientation=document.source.orientation;
  const sign=orientation&&typeof orientation==="object"&&"sign" in orientation&&orientation.sign===-1?-1:1;
  const plan=prepared.plan;
  function differential(point:SurfaceCommandPoint){
    const diff=plan.evaluate(point,{method:"automatic"});
    const metric=computeMathematicalSurfaceMetric(diff,sign);
    const curvature=computeMathematicalSurfaceCurvature(metric);
    return {diff,metric,curvature};
  }
  function probe(point:SurfaceCommandPoint){
    const {diff,metric,curvature}=differential(point);
    return {point,position:diff.position,regularity:diff.regularity,normal:metric.normal,
      area:metric.areaElement,K:curvature.K,H:curvature.H,k1:curvature.k1,k2:curvature.k2,
      reason:diff.status!=="value"?diff.reason:curvature.reason};
  }
  function sample(side:number){
    if(!Number.isInteger(side)||side<3||side>31)throw Error("Use 3 to 31 samples per axis.");
    const [xs,ys]=plan.axes.map(({min,max})=>Array.from({length:side},(_,k)=>k===side-1?max:min+(max-min)*k/(side-1)));
    const points=xs.flatMap(x=>ys.map(y=>probe([x,y])));
    const faces:number[][]=[];
    for(let i=0;i<side-1;i++)for(let j=0;j<side-1;j++){
      const n=i*side+j,face=[n,n+side,n+side+1,n+1];
      if(face.every(k=>points[k].position!==null))faces.push(face);
    }
    return {side,points,faces,missing:points.filter(p=>!p.position).length};
  }
  return {axes:plan.axes,probe,sample,differential};
}

/** Atlas radii use the exact same admission policy as Surface gallery controls. */
export function nativeTorusPlot(R:number,r:number):NativeSurfacePlot{
  const document=createAtlasSurfaceDocument(createAtlasReference("torus",{R,r}));
  const source="ParametricPlot3D[{("+R+"+"+r+" Cos[v]) Cos[u],("+R+"+"+r+" Cos[v]) Sin[u],"+r+" Sin[v]},{u,0,2 Pi},{v,0,2 Pi}]";
  return {kind:"Graphics3D",document,source};
}

export function runSurfaceCommand(source:string):NativeSurfacePlot|number|number[]{
  if(typeof source!=="string"||source.length>1024)throw Error("Use at most 1024 characters.");
  const tokens=source.match(/[A-Za-z][A-Za-z0-9]*|\d+(?:\.\d+)?|\.\d+|[^\s]/g)??[];
  if(tokens.length>256)throw Error("Surface command exceeds 256 tokens.");
  const name=tokens[0]??"",query=["M3DSurfacePoint","M3DCurvature","M3DMeanCurvature"].includes(name);
  const [body,point]=query?items(tokens.slice(1),"[",2):[tokens,[]];
  const result=plot(body,query?body.join(" "):source);
  const evaluator=prepareNativeSurface(result.document);
  if(!query)return result;
  const [u,v]=items(point,"{",2).map(constant);
  const sample=evaluator.probe([u,v]);
  const value=name==="M3DSurfacePoint"?sample.position:name==="M3DCurvature"?sample.K:sample.H;
  if(value===null)throw Error("Surface probe unavailable ("+sample.reason+").");
  return typeof value==="number"?value:Array.from(value);
}
