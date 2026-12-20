import { graphImplicitComponents } from "./graph2dComponent";
import { evaluateGraph2DExpression } from "./graph2dExpression";
import { promoteGraph2DToCurve } from "./graph2dInterop";
import { prepareNativeCurveStudy } from "./nativeCurveStudy";
import type { Graph2DDocument } from "./graph2dDocument";

export type VisitRequest = { objectId:string; coordinate:number; branch?:string };
export function inspectGraphVisit(document:Graph2DDocument, request:VisitRequest) {
  const {objectId,coordinate:t,branch}=request;
  const object=document.source.objects.find(o=>o.id===objectId);
  if(!object||!Number.isFinite(t))throw Error("Choose a finite coordinate on the selected object.");
  const source=document.identity;
  if(object.kind==="implicit"){
    const {components}=graphImplicitComponents(document,object);
    const paths=components.map(c=>({key:c.key,walk:c.walk,last:c.points.length-1}));
    const path=components.find(c=>c.key===branch);
    if(!path)return {paths,visit:null};
    const segment=Math.min(Math.floor(t),path.points.length-2),local=t-segment;
    if(segment<0||local>1)throw Error("Sample outside this walk.");
    const a=path.points[segment]!,b=path.points[segment+1]!;
    const x=a[0]+local*(b[0]-a[0]),y=a[1]+local*(b[1]-a[1]);
    const variables=Object.fromEntries(document.source.variables.map(v=>[v.name,v.value]));
    const f=(x:number,y:number)=>{
      const r=evaluateGraph2DExpression(object.expression.ast,{...variables,x,y});
      return r.ok?r.value:NaN;
    };
    const h=1e-6*Math.max(1,Math.abs(x),Math.abs(y));
    const dx=(f(x+h,y)-f(x-h,y))/(2*h),dy=(f(x,y+h)-f(x,y-h))/(2*h);
    const norm=Math.hypot(dx,dy),sign=dx*(b[1]-a[1])-dy*(b[0]-a[0])<0?-1:1;
    const tangent=Number.isFinite(norm)&&norm>1e-10?{x:-sign*dy/norm,y:sign*dx/norm}:null;
    return {paths,visit:{source,objectId,coordinate:t,kind:"sample",branch,segment,local,walk:path.walk,
      residual:Math.abs(f(x,y)),x,y,tangent,speed:null,curvature:null,
      slope:tangent&&Math.abs(tangent.x)>1e-12?tangent.y/tangent.x:null}};
  }
  if(object.kind!=="explicit-cartesian"&&object.kind!=="parametric"&&object.kind!=="polar")
    throw Error("No curve parameter.");
  const study=prepareNativeCurveStudy(promoteGraph2DToCurve(document,objectId).document);
  const {point,tangent,speed,curvature}=study.visit(t,{maxEvaluations:1});
  if(!point)throw Error("No point at this coordinate.");
  return {paths:[],visit:{source,objectId,coordinate:t,branch:objectId,
    kind:object.kind==="polar"?"θ":object.kind==="parametric"?"t":"x",
    x:point[0]!,y:point[1]!,speed,curvature,tangent,
    slope:tangent&&Math.abs(tangent.x)>1e-12?tangent.y/tangent.x:null}};
}
