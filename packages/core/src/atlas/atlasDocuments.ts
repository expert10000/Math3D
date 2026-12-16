import {parseGraph2DExpression} from "../graph2dExpression";
import {createGraph2DDocument,type Graph2DDomain,type Graph2DGraphObject} from "../graph2dDocument";
import {createGraph2DPreset,type Graph2DPresetCategory} from "../graph2dPresets";
import {createSurfaceDocument} from "../surfaceDocument";
import {atlasParameters,checkAtlasRepresentation,curveAtlasRegistry,surfaceAtlasRegistry,resolvedAtlasInterval,resolveCurveIntervals,type AtlasRepresentation,type AtlasMode} from "./atlasRegistry";
import {bindAtlasExpression} from "./atlasExpression";

function select(mode:AtlasMode,id:string,values:Readonly<Record<string,number>>,index?:number){
  const entry=(mode==="curve"?curveAtlasRegistry:surfaceAtlasRegistry).get(id);
  if(!entry)throw new TypeError("Unknown Atlas entry.");
  const representationIndex=index??entry.canonicalRepresentation;
  const rep=entry.representations[representationIndex];
  if(!rep)throw new TypeError("Unknown Atlas representation.");
  const p=atlasParameters(entry,values),available=checkAtlasRepresentation(mode,entry,rep,p);
  if(!available.available)throw new TypeError(available.reason);
  return {entry,rep,p,representationIndex};
}
const domain=(min:number,max:number):Graph2DDomain=>({min,max,includeMin:true,includeMax:true});
export function createCurveAtlasPreset(id:string,values:Readonly<Record<string,number>>={},index?:number){
  const {entry,rep,p,representationIndex}=select("curve",id,values,index);
  const expr=<T extends "x"|"t"|"theta"|"xy">(coordinate:string,variable:T)=>{
    const vars=variable==="xy"?["x","y"]:[variable];
    const source=bindAtlasExpression(rep.expressions[coordinate]!,p,vars);
    const parsed=parseGraph2DExpression(source,vars);
    if(!parsed.ok)throw new TypeError("Bound Graph expression could not be parsed.");
    return {source,variable,ast:parsed.ast};
  };
  let objects:Graph2DGraphObject[];
  let category:Graph2DPresetCategory;
  if(rep.kind==="implicit"){
    const [x0,x1,y0,y1]=rep.plotWindow!;
    objects=[{id:"atlas_1",label:entry.name,kind:"implicit",expression:expr("F","xy"),domain:domain(x0!,x1!),yDomain:domain(y0!,y1!)}];
    category="Implicit and regions";
  }else{
    const intervals=resolveCurveIntervals(entry,rep,p);
    if(intervals.length>6)throw new TypeError("Too many Graph branches for an Atlas preset.");
    category=rep.kind==="parametric"?"Parametric":rep.kind==="polar"?"Polar":"Algebra";
    objects=intervals.map((d,i)=>{
      const base={id:"atlas_"+(i+1),label:entry.name+(intervals.length>1?" · branch "+(i+1):""),domain:d};
      if(rep.kind==="parametric")return {...base,kind:"parametric",xExpression:expr("x","t"),yExpression:expr("y","t")};
      if(rep.kind==="polar")return {...base,kind:"polar",rExpression:expr("r","theta")};
      return {...base,kind:"explicit-cartesian",expression:expr("y","x")};
    });
  }
  const doc=createGraph2DDocument({source:{objects,variables:[],assumptions:[]},title:entry.name,stableKey:["curve-atlas",1,id,representationIndex,p]});
  const template=rep.plotWindow?createGraph2DDocument({...doc,stableKey:["curve-atlas",1,id,representationIndex,p],
    display:{...doc.display,viewport:{xMin:rep.plotWindow[0]!,xMax:rep.plotWindow[1]!,yMin:rep.plotWindow[2]!,yMax:rep.plotWindow[3]!,aspect:"equal"}}}):doc;
  return createGraph2DPreset({id:"atlas-"+entry.id,version:1,title:entry.name,description:entry.geometryNotes.slice(0,1200),
    category,tags:["curve-atlas",entry.category],difficulty:"intermediate",learningGoals:["Inspect the bounded native curve; its reference formula and parameter values are in the catalogue."],
    featuredOrder:null,costClass:"starter",template,sidecars:[],attribution:{author:"Math3D independent normalized definition",source:entry.source.url,license:"Mathematical definition; original Math3D implementation"}});
}
const chartAxis=(rep:AtlasRepresentation,key:string,p:Readonly<Record<string,number>>,label:string)=>{
  const original=resolvedAtlasInterval(rep.plotDomain![key]!,p);
  const inset=(original.max-original.min)*0.0001;
  return {original,editor:{min:original.min+(original.includeMin?0:inset),max:original.max-(original.includeMax?0:inset),periodic:false,label}};
};
export function createSurfaceAtlasCandidateDocument(id:string,values:Readonly<Record<string,number>>={},index?:number,instanceKey="reference"){
  const {entry,rep,p,representationIndex}=select("surface",id,values,index);
  const height=rep.kind==="height",vars=height?["x","y"]:["u","v"],rename:Readonly<Record<string,string>>=height?{x:"u",y:"v"}:{};
  const u=chartAxis(rep,height?"x":"u",p,"u"),v=chartAxis(rep,height?"y":"v",p,"v");
  const expr=(k:string)=>bindAtlasExpression(rep.expressions[k]!,p,vars,"surface",rename);
  const expressions=height?{x:"u",y:"v",z:expr("z")}:{x:expr("x"),y:expr("y"),z:expr("z")};
  return createSurfaceDocument({stableKey:["surface-atlas-candidate",1,id,representationIndex,p,instanceKey],
    metadata:{title:entry.name+" (Atlas chart)"},source:{representation:"parametric",domain:{kind:"parameter",u:u.editor,v:v.editor},
      orientation:{convention:"parameter-cross",sign:1,description:"Parameter chart normal; no global orientation asserted."},
      units:{length:"unitless",angle:"rad"},definition:{familyId:"atlas.candidate.v1."+id,expressions},
      parameters:{candidateVersion:1,candidateId:entry.id,candidateRepresentation:representationIndex,candidateParameters:p,
        candidateSource:entry.source.url,originalChart:{u:u.original,v:v.original},openChart:true},branchPolicy:null}});
}
