import {Vector3} from "three";
import type {GeometryAnalyticSurfaceDefinition} from "./exactSurfaceAnalysis";
import type {SurfaceColorData,SurfaceContourSampling} from "./surfaceColorTypes";
import {contourFraction,refineContourRoot,straddlesContour,type ContourPoint} from "./contourRoot";

type UV=[number,number];
type Sample={id:string;uv:UV|null;point:ContourPoint;value:number|null};
export type SurfaceContourInput={definition:GeometryAnalyticSurfaceDefinition|null;scalar:(p:Vector3,uv:UV|null)=>number|null;
  positions:number[];indices:number[];values:(number|null)[];levels:number[];detail?:"balanced"|"fine";
  /** Reevaluate a continuous world-coordinate scalar on the actual triangle surface. */
  meshScalar?:boolean;
  joinTriangleSegments?:boolean;
  /** Test/embedding limits may only reduce the standard workload budget. */
  limits?:{evaluations?:number;segments?:number}};

/** Sampled contours, with explicit workload and unresolved-detail reporting; not a completeness certificate. */
export function traceSurfaceColorContours(input:SurfaceContourInput):{contours:SurfaceColorData["contours"];sampling:SurfaceContourSampling}{
  const d=input.definition&&!input.definition.trims.length?input.definition:null,detail=input.detail??"balanced";
  const maxDepth=detail==="fine"?6:4,base=16,grid=base*2**(maxDepth+1);
  const bounded=(value:number|undefined,maximum:number)=>Number.isFinite(value)?Math.min(maximum,Math.max(0,Math.floor(value!))):maximum;
  const maxEvaluations=bounded(input.limits?.evaluations,detail==="fine"?360000:120000);
  const maxSegments=bounded(input.limits?.segments,25000);
  const sampling:SurfaceContourSampling={method:d?"adaptive-source":input.meshScalar?"adaptive-triangle":"triangle-linear",detail,evaluations:0,cells:0,maxDepth:0,
    depthLimitReached:false,budgetLimited:false,segmentLimitReached:false,sampledRange:null};
  const contours:SurfaceColorData["contours"]=[],edges=new Map<string,ContourPoint|null>(),emitted=new Set<string>();
  const levels=Array.from(new Set(input.levels.filter(Number.isFinite))).sort((a,b)=>a===0?-1:b===0?1:a-b);
  const min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);
  for(let i=0;i+2<input.positions.length;i+=3){const p=new Vector3().fromArray(input.positions,i);if(p.toArray().every(Number.isFinite)){min.min(p);max.max(p);}}
  const extent=max.distanceTo(min),magnitude=Math.max(...min.toArray().map(Math.abs),...max.toArray().map(Math.abs));
  const joinTolerance=Math.max(Number.MIN_VALUE,extent*1e-12,magnitude*Number.EPSILON*8);
  const worldTolerance=Math.max(joinTolerance*8,extent*(detail==="fine"?5e-5:5e-4));
  const finishMesh=()=>{
    // Keep roots intact but share adjacent endpoints instead of persisting thousands of two-point objects.
    const compact:SurfaceColorData["contours"]=[];
    for(const level of levels){
      const lines=contours.filter(c=>c.level===level),nodes=new Map<string,{point:ContourPoint;edges:number[]}>();
      const key=(p:ContourPoint)=>p.map(v=>Math.round(v/joinTolerance)).join(",");
      const links=lines.map((line,i)=>{const a=key(line.points[0]),b=key(line.points[1]);
        for(const [id,p] of [[a,line.points[0]],[b,line.points[1]]] as const){const node=nodes.get(id)??{point:p,edges:[]};node.edges.push(i);nodes.set(id,node);}return[a,b];});
      const used=new Set<number>();
      const trace=(start:string,edge:number)=>{let current=start,next=edge;const points:ContourPoint[]=[nodes.get(start)!.point];
        while(!used.has(next)){used.add(next);const pair=links[next];current=pair[0]===current?pair[1]:pair[0];points.push(nodes.get(current)!.point);
          const node=nodes.get(current)!;if(node.edges.length!==2)break;const candidate=node.edges.find(id=>!used.has(id));if(candidate===undefined)break;next=candidate;}
        for(let i=0;i<points.length-1;i+=255)compact.push({level,points:points.slice(i,i+256)});
      };
      for(const [id,node] of nodes)if(node.edges.length!==2)for(const edge of node.edges)if(!used.has(edge))trace(id,edge);
      links.forEach((pair,i)=>{if(!used.has(i))trace(pair[0],i);});
    }
    return{contours:compact,sampling};
  };
  const evaluatePoint=(point:ContourPoint):{point:ContourPoint;value:number|null}|null=>{
    if(sampling.evaluations>=maxEvaluations){sampling.budgetLimited=true;return null;}sampling.evaluations++;
    const raw=point.every(Number.isFinite)?input.scalar(new Vector3(...point),null):null;
    return{point,value:raw!==null&&Number.isFinite(raw)?raw:null};
  };
  const evaluate=(uv:UV):{point:ContourPoint;value:number|null}|null=>{
    if(sampling.evaluations>=maxEvaluations){sampling.budgetLimited=true;return null;}sampling.evaluations++;
    const point=d!.evaluate(...uv) as ContourPoint;
    const raw=point.every(Number.isFinite)?input.scalar(new Vector3(...point),uv):null;
    const value=raw!==null&&Number.isFinite(raw)?raw:null;
    return{point,value};
  };
  const root=(a:Sample,b:Sample,level:number):ContourPoint|null=>{
    if(a.value===null||b.value===null||!straddlesContour(a.value,b.value,level))return null;
    const key=`${level}:${a.id<b.id?`${a.id}|${b.id}`:`${b.id}|${a.id}`}`;
    if(edges.has(key))return edges.get(key)!;
    let point:ContourPoint|null;
    if(d&&a.uv&&b.uv)point=refineContourRoot(a,b,level,t=>{
      const uv:UV=[a.uv![0]*(1-t)+b.uv![0]*t,a.uv![1]*(1-t)+b.uv![1]*t];
      return evaluate(uv)??{point:[NaN,NaN,NaN],value:null};
    });
    else if(input.meshScalar)point=refineContourRoot(a,b,level,t=>evaluatePoint(a.point.map((v,i)=>(1-t)*v+t*b.point[i]) as ContourPoint)??{point:[NaN,NaN,NaN],value:null});
    else{const t=contourFraction(a.value,b.value,level);point=a.point.map((v,i)=>(1-t)*v+t*b.point[i]) as ContourPoint;}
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
    if(input.meshScalar){
      const cache=new Map<string,Sample>();
      const at=(id:string,point:ContourPoint):Sample|null=>{
        const found=cache.get(id);if(found)return found;
        const evaluated=evaluatePoint(point);if(!evaluated)return null;
        const sample={...evaluated,id:`t${cache.size}`,uv:null};cache.set(id,sample);
        if(sample.value!==null)sampling.sampledRange=sampling.sampledRange?[Math.min(sampling.sampledRange[0],sample.value),Math.max(sampling.sampledRange[1],sample.value)]:[sample.value,sample.value];
        return sample;
      };
      const mid=(a:Sample,b:Sample)=>at(a.id<b.id?`m(${a.id}|${b.id})`:`m(${b.id}|${a.id})`,a.point.map((v,i)=>v/2+b.point[i]/2) as ContourPoint);
      const limitDepth=detail==="fine"?10:8,minimumDepth=input.indices.length<=3000?(detail==="fine"?2:1):0;
      const visit=(a:Sample,b:Sample,c:Sample,depth:number,level:number)=>{
        if(sampling.budgetLimited||sampling.segmentLimitReached)return;
        sampling.cells++;sampling.maxDepth=Math.max(sampling.maxDepth,depth);
        const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a),center=at(`c(${[a.id,b.id,c.id].sort().join("|")})`,a.point.map((v,i)=>v/3+b.point[i]/3+c.point[i]/3) as ContourPoint);
        if(!ab||!bc||!ca||!center)return;
        const p=[a,b,c,ab,bc,ca,center],valid=p.filter(s=>s.value!==null);if(!valid.length)return;
        const scale=Math.max(...valid.map(s=>Math.abs(s.value!)),Number.MIN_VALUE),v=p.map(s=>s.value===null?null:s.value/scale);
        const lo=Math.min(...valid.map(s=>s.value!/scale)),hi=Math.max(...valid.map(s=>s.value!/scale));
        let error=0;
        for(let i=0;i<3;i++)if(v[i]!==null&&v[(i+1)%3]!==null&&v[i+3]!==null)error=Math.max(error,Math.abs(v[i+3]!-(v[i]!/2+v[(i+1)%3]!/2)));
        if(valid.length===7)error=Math.max(error,Math.abs(v[6]!-(v[0]!/3+v[1]!/3+v[2]!/3)));
        if(valid.length===7&&lo===hi&&error===0)return;
        const candidates=[level].filter(level=>level/scale>=lo-2*error&&level/scale<=hi+2*error);
        if(!candidates.length&&valid.length===7&&depth>=minimumDepth)return;
        const distance=(x:Sample,y:Sample)=>Math.hypot(...x.point.map((n,i)=>n-y.point[i]));
        const slope=valid.length===7?Math.max(...[0,1,2].map(i=>Math.abs(v[i]!-v[(i+1)%3]!)/Math.max(distance(p[i],p[(i+1)%3]),Number.MIN_VALUE))):0;
        const unresolved=valid.length!==7||(error>0&&(slope===0||error/slope>worldTolerance));
        if((unresolved||depth<minimumDepth)&&depth<limitDepth){visit(a,ab,ca,depth+1,level);visit(ab,b,bc,depth+1,level);visit(ca,bc,c,depth+1,level);visit(ab,bc,ca,depth+1,level);return;}
        if(unresolved)sampling.depthLimitReached=true;
        const perimeter=[a,ab,b,bc,c,ca];
        for(const level of candidates)for(let i=0;i<6;i++){
          emit([center,perimeter[i],perimeter[(i+1)%6]],level);if(sampling.budgetLimited||sampling.segmentLimitReached)return;
        }
      };
      for(const level of levels)for(let i=0;i+2<input.indices.length;i+=3){
        const triangle=input.indices.slice(i,i+3).map(id=>at(String(id),input.positions.slice(id*3,id*3+3) as ContourPoint));
        if(triangle.every(Boolean))visit(triangle[0]!,triangle[1]!,triangle[2]!,0,level);
        if(sampling.budgetLimited||sampling.segmentLimitReached)return finishMesh();
      }
      return finishMesh();
    }
    const samples=input.values.map((value,i):Sample=>({id:String(i),uv:null,point:input.positions.slice(3*i,3*i+3) as ContourPoint,value:value!==null&&Number.isFinite(value)?value:null}));
    for(const level of levels)for(let i=0;i+2<input.indices.length;i+=3){emit(input.indices.slice(i,i+3).map(id=>samples[id]),level);if(sampling.segmentLimitReached)return input.joinTriangleSegments?finishMesh():{contours,sampling};}
    return input.joinTriangleSegments?finishMesh():{contours,sampling};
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
