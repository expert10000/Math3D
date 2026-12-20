import { structuralHash } from "./documentIdentity";
import { evaluateGraph2DExpression } from "./graph2dExpression";
import { sampleGraph2DImplicit, type Graph2DContourRequest } from "./graph2dImplicit";
import type { Graph2DDocument, Graph2DImplicitObject } from "./graph2dDocument";
import type { CurveDocumentSource } from "./curveDocument";

type Point = readonly [number,number];
export type GraphComponentSelection = Readonly<{key:string; reverse?:boolean; start?:number; end?:number}>;
const distance=(p:Point,q:Point)=>Math.hypot(p[0]-q[0],p[1]-q[1]);

/** Each walk stops at a failed correction or a critical point. Never join separate walks by proximity. */
export function traceImplicitComponents(request:Graph2DContourRequest) {
  const {object,viewport:v}=request, artifact=sampleGraph2DImplicit(request);
  const xMin=Math.max(v.xMin,object.domain.min), xMax=Math.min(v.xMax,object.domain.max);
  const yMin=Math.max(v.yMin,object.yDomain.min), yMax=Math.min(v.yMax,object.yDomain.max);
  const span=Math.max(xMax-xMin,yMax-yMin), h=span*1e-6;
  const maxStep=Math.max(span*1e-8,2*artifact.resolutionPx*Math.max((v.xMax-v.xMin)/request.width,(v.yMax-v.yMin)/request.height));
  let evaluations=0,stops=0;
  function value(x:number,y:number) {
    if(++evaluations>100000 || (request.deadlineMs!==undefined && Date.now()>request.deadlineMs))return NaN;
    const r=evaluateGraph2DExpression(object.expression.ast,{...request.variables,x,y});
    return r.ok?r.value:NaN;
  }
  const boundary=(x:number,min:number,max:number)=>Math.min(Math.abs(x-min),Math.abs(x-max))<span*1e-10;
  function correct(x:number,y:number) {
    const fixedX=boundary(x,xMin,xMax), fixedY=boundary(y,yMin,yMax);
    const origin:Point=[x,y];
    for(let i=0;i<7;i++){
      const f=value(x,y), dx=(value(x+h,y)-value(x-h,y))/(2*h),dy=(value(x,y+h)-value(x,y-h))/(2*h);
      const gradient=Math.hypot(dx,dy);
      if(!Number.isFinite(gradient)||gradient<1e-10||!Number.isFinite(f))break;
      if(Math.abs(f)<1e-9 && Math.abs(f)/gradient<span*1e-8)
        return {p:[x,y] as Point,residual:Math.abs(f),normal:[dx/gradient,dy/gradient] as Point};
      // Keep boundary intersections on the clipping edge.
      const a=fixedX?0:dx,b=fixedY?0:dy,d=a*a+b*b;
      if(!d)break;
      x-=f*a/d;y-=f*b/d;
      if(x<xMin||x>xMax||y<yMin||y>yMax||distance(origin,[x,y])>maxStep)break;
    }
    return null;
  }
  const components:{points:Point[];key:string;closed:boolean;clipped:boolean;maxResidual:number;length:number;walk:number}[]=[];
  artifact.segments.forEach((segment,walk)=>{
    let points:Point[]=[],maxResidual=0,length=0,normal:Point|undefined;
    function flush(){
      if(points.length>1){
        const first=points[0]!,last=points.at(-1)!;
        const closed=distance(first,last)<span*1e-10;
        const clipped=!closed&&[first,last].some(([x,y])=>boundary(x,xMin,xMax)||boundary(y,yMin,yMax));
        components.push({points,key:structuralHash(points),closed,clipped,maxResidual,length,walk});
      }
      points=[];normal=undefined;maxResidual=length=0;
    }
    for(const point of segment.points){
      const hit=correct(point.x,point.y);
      if(!hit){stops++;flush();continue;}
      if(normal && normal[0]*hit.normal[0]+normal[1]*hit.normal[1]<.2){stops++;flush();}
      const previous=points.at(-1);
      if(previous&&distance(previous,hit.p)<=span*1e-13)continue;
      if(previous)length+=distance(previous,hit.p);
      points.push(hit.p);normal=hit.normal;maxResidual=Math.max(maxResidual,hit.residual);
    }
    flush();
  });
  const {unresolvedCells,ambiguousCells,converged}=artifact;
  return {components,stops,evaluations,unresolvedCells,ambiguousCells,converged:converged&&!stops,
    reason:components.length?"":stops||unresolvedCells||!converged?"No regular component resolved. Refine or choose a smaller region.":"No component in this rectangle."};
}

export const graphImplicitComponents=(graph:Graph2DDocument,object:Graph2DImplicitObject)=>
  traceImplicitComponents({object,variables:Object.fromEntries(graph.source.variables.map(v=>[v.name,v.value])),
    viewport:graph.display.viewport,width:768,height:768,policy:graph.display.sampling});

export function implicitCurveSource(graph:Graph2DDocument,object:Graph2DImplicitObject,selection:GraphComponentSelection):CurveDocumentSource{
  const trace=graphImplicitComponents(graph,object);
  const matches=trace.components.filter(c=>c.key===selection.key);
  if(matches.length!==1)throw Error(trace.reason||"Component changed or ambiguous. Select the branch again.");
  const part=matches[0]!,start=selection.start??0,end=selection.end??part.points.length-1;
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end||end>=part.points.length)throw Error("Choose a valid sample interval.");
  const points=part.points.slice(start,end+1);
  if(selection.reverse)points.reverse();
  const closed=part.closed&&points.length===part.points.length;
  const {xMin,xMax,yMin,yMax}=graph.display.viewport;
  return {representation:"polyline",dimension:2,domain:{parameter:"sample",min:0,max:points.length-1,closed,periodic:false},
    units:{position:"unitless",parameter:"sample",angle:"rad"},orientation:{direction:selection.reverse?"reverse":"forward"},derivatives:{},
    definition:{familyId:"graph2d.implicit",expressions:{implicit:object.expression.source},points,pointCount:points.length,
      settings:{xMin,xMax,yMin,yMax,component:part.key,walk:part.walk,start,end,clipped:part.clipped,maxResidual:part.maxResidual,
        unresolvedCells:trace.unresolvedCells,ambiguousCells:trace.ambiguousCells,stops:trace.stops,converged:trace.converged}},
    dependencies:graph.source.variables.map(v=>({...v,kind:"parameter"}))};
}
