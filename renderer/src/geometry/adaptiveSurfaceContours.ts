import {Vector3} from "three";
import type {GeometryAnalyticSurfaceDefinition} from "./exactSurfaceAnalysis";
import type {SurfaceColorData,SurfaceContourSampling} from "./surfaceColorTypes";
import {contourFraction,refineContourRoot,straddlesContour,type ContourPoint} from "./contourRoot";

type UV=[number,number];
type Sample={id:string;uv:UV|null;point:ContourPoint;value:number|null};
export type SurfaceContourInput={definition:GeometryAnalyticSurfaceDefinition|null;scalar:(p:Vector3,uv:UV|null)=>number|null;
  positions:number[];indices:number[];values:(number|null)[];levels:number[];detail?:"balanced"|"fine";
  /** Test/embedding limits may only reduce the standard workload budget. */
  limits?:{evaluations?:number;segments?:number}};

/** Sampled contours, with explicit workload and unresolved-detail reporting; not a completeness certificate. */
export function traceSurfaceColorContours(input:SurfaceContourInput):{contours:SurfaceColorData["contours"];sampling:SurfaceContourSampling}{
  const d=input.definition&&!input.definition.trims.length?input.definition:null,detail=input.detail??"balanced";
  const maxDepth=detail==="fine"?6:4,base=16,grid=base*2**(maxDepth+1);
  const bounded=(value:number|undefined,maximum:number)=>Number.isFinite(value)?Math.min(maximum,Math.max(0,Math.floor(value!))):maximum;
  const maxEvaluations=bounded(input.limits?.evaluations,detail==="fine"?360000:120000);
  const maxSegments=bounded(input.limits?.segments,25000);
  const sampling:SurfaceContourSampling={method:d?"adaptive-source":"triangle-linear",detail,evaluations:0,cells:0,maxDepth:0,
    depthLimitReached:false,budgetLimited:false,segmentLimitReached:false,sampledRange:null};
  const contours:SurfaceColorData["contours"]=[],edges=new Map<string,ContourPoint|null>(),emitted=new Set<string>();
  const levels=Array.from(new Set(input.levels.filter(Number.isFinite))).sort((a,b)=>a===0?-1:b===0?1:a-b);
  const min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);
  for(let i=0;i+2<input.positions.length;i+=3){const p=new Vector3().fromArray(input.positions,i);if(p.toArray().every(Number.isFinite)){min.min(p);max.max(p);}}
  const extent=max.distanceTo(min),magnitude=Math.max(...min.toArray().map(Math.abs),...max.toArray().map(Math.abs));
  const joinTolerance=Math.max(Number.MIN_VALUE,extent*1e-12,magnitude*Number.EPSILON*8);
  const worldTolerance=Math.max(joinTolerance*8,extent*(detail==="fine"?5e-5:5e-4));
  const evaluate=(uv:UV):{point:ContourPoint;value:number|null}|null=>{
    if(sampling.evaluations>=maxEvaluations){sampling.budgetLimited=true;return null;}sampling.evaluations++;
    const point=d!.evaluate(...uv) as ContourPoint;
    const raw=point.every(Number.isFinite)?input.scalar(new Vector3(...point),uv):null;
    const value=raw!==null&&Number.isFinite(raw)?raw:null;
    return{point,value};
  };
  const root=(a:Sample,b:Sample,level:number):ContourPoint|null=>{
    const key=`${level}:${a.id<b.id?`${a.id}|${b.id}`:`${b.id}|${a.id}`}`;
    if(edges.has(key))return edges.get(key)!;
    let point:ContourPoint|null=null;
    if(a.value!==null&&b.value!==null&&straddlesContour(a.value,b.value,level)){
      if(d&&a.uv&&b.uv)point=refineContourRoot(a,b,level,t=>{
        const uv:UV=[a.uv![0]*(1-t)+b.uv![0]*t,a.uv![1]*(1-t)+b.uv![1]*t];
        return evaluate(uv)??{point:[NaN,NaN,NaN],value:null};
      });
      else{const t=contourFraction(a.value,b.value,level);point=a.point.map((v,i)=>(1-t)*v+t*b.point[i]) as ContourPoint;}
    }
    edges.set(key,point);return point;
  };
  const emit=(triangle:Sample[],level:number)=>{
    if(triangle.some(p=>p.value===null)||triangle.every(p=>p.value===level))return;
    const roots:ContourPoint[]=[];
    for(let i=0;i<3;i++){const p=root(triangle[i],triangle[(i+1)%3],level);
      if(p&&p.every(Number.isFinite)&&!roots.some(q=>Math.hypot(...p.map((v,i)=>v-q[i]))<=joinTolerance))roots.push(p);}
    if(roots.length!==2)return;
    const key=`${level}:${roots.map(p=>p.map(v=>Math.round(v/joinTolerance)).join(",")).sort().join("|")}`;
    if(emitted.has(key))return;emitted.add(key);
    if(contours.length>=maxSegments){sampling.segmentLimitReached=true;return;}
    contours.push({level,points:roots});
  };
  if(!d){
    const samples=input.values.map((value,i):Sample=>({id:String(i),uv:null,point:input.positions.slice(3*i,3*i+3) as ContourPoint,value:value!==null&&Number.isFinite(value)?value:null}));
    for(const level of levels)for(let i=0;i+2<input.indices.length;i+=3){emit(input.indices.slice(i,i+3).map(id=>samples[id]),level);if(sampling.segmentLimitReached)return{contours,sampling};}
    return{contours,sampling};
  }
  if(![d.domain.u.min,d.domain.u.max,d.domain.v.min,d.domain.v.max].every(Number.isFinite)||d.domain.u.max<=d.domain.u.min||d.domain.v.max<=d.domain.v.min)
    throw new Error("Contour sampling needs finite, increasing source parameter domains.");
  const samples=new Map<string,Sample>();
  const sample=(x:number,y:number):Sample|null=>{
    const id=`${x},${y}`,cached=samples.get(id);if(cached)return cached;
    const uv:UV=[d.domain.u.min+x/grid*(d.domain.u.max-d.domain.u.min),d.domain.v.min+y/grid*(d.domain.v.max-d.domain.v.min)];
    const result=evaluate(uv);if(!result)return null;
    const next={...result,id,uv};samples.set(id,next);
    if(next.value!==null)sampling.sampledRange=sampling.sampledRange?[Math.min(sampling.sampledRange[0],next.value),Math.max(sampling.sampledRange[1],next.value)]:[next.value,next.value];
    return next;
  };
  const distance=(a:Sample,b:Sample)=>Math.hypot(...a.point.map((v,i)=>v-b.point[i]));
  const visit=(x:number,y:number,size:number,depth:number)=>{
    if(sampling.budgetLimited||sampling.segmentLimitReached)return;
    sampling.cells++;sampling.maxDepth=Math.max(sampling.maxDepth,depth);
    const h=size/2,coordinates=[[x,y],[x+h,y],[x+size,y],[x+size,y+h],[x+size,y+size],[x+h,y+size],[x,y+size],[x,y+h],[x+h,y+h]];
    const requested=coordinates.map(([a,b])=>sample(a,b));if(requested.some(p=>!p))return;
    const p=requested as Sample[],valid=p.filter(s=>s.value!==null);if(!valid.length)return;
    const scale=Math.max(...valid.map(s=>Math.abs(s.value!)),Number.MIN_VALUE);
    const values=p.map(s=>s.value===null?null:s.value/scale),lo=Math.min(...valid.map(s=>s.value!/scale)),hi=Math.max(...valid.map(s=>s.value!/scale));
    let error=0,geometryError=0;
    for(let i=0;i<8;i+=2){const a=p[i],b=p[(i+2)%8],m=p[i+1];
      if(values[i]!==null&&values[(i+2)%8]!==null&&values[i+1]!==null)error=Math.max(error,Math.abs(values[i+1]!-(values[i]!/2+values[(i+2)%8]!/2)));
      geometryError=Math.max(geometryError,Math.hypot(...m.point.map((v,j)=>v-(a.point[j]/2+b.point[j]/2))));
    }
    if(valid.length===9)error=Math.max(error,Math.abs(values[8]!-(values[0]!/4+values[2]!/4+values[4]!/4+values[6]!/4)));
    if(valid.length===9&&lo===hi&&error===0)return;
    const candidates=levels.filter(level=>level/scale>=lo-2*error&&level/scale<=hi+2*error);
    if(!candidates.length&&valid.length===9)return;
    const slope=Math.max(valid.length===9?Math.abs(values[3]!-values[7]!)/Math.max(distance(p[3],p[7]),Number.MIN_VALUE):0,
      valid.length===9?Math.abs(values[5]!-values[1]!)/Math.max(distance(p[5],p[1]),Number.MIN_VALUE):0);
    const contourError=error===0?0:slope>0?error/slope:Infinity;
    const unresolved=valid.length!==9||geometryError>worldTolerance||contourError>worldTolerance;
    if(unresolved&&depth<maxDepth){visit(x,y,h,depth+1);visit(x+h,y,h,depth+1);visit(x+h,y+h,h,depth+1);visit(x,y+h,h,depth+1);return;}
    if(unresolved)sampling.depthLimitReached=true;
    for(const level of candidates)for(let i=0;i<8;i++){
      emit([p[8],p[i],p[(i+1)%8]],level);if(sampling.budgetLimited||sampling.segmentLimitReached)return;
    }
  };
  const step=grid/base;
  for(let y=0;y<grid;y+=step)for(let x=0;x<grid;x+=step){visit(x,y,step,0);if(sampling.budgetLimited||sampling.segmentLimitReached)return{contours,sampling};}
  return{contours,sampling};
}
