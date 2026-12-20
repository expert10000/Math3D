import { parametricDet, parametricDot, parametricNorm, parametricScale, parametricSubtract,
  type BoundedParametricEvaluator, type ParametricPoint } from "./graph2dParametricJets";
export type ParametricBranchInterval = Readonly<{ min: number; max: number }>;
export type ParametricPairSeed = Readonly<{ first: ParametricBranchInterval; second: ParametricBranchInterval;
  firstParameter: number; secondParameter: number; chordDistance: number; chordIntersects: boolean }>;
export type ParametricPairScan = Readonly<{ candidates: readonly ParametricPairSeed[];
  status: "complete" | "incomplete"; diagnostics: readonly string[]; cells: number; pairs: number; coordinateScale: number }>;
type Cell = { i:number; min:number; max:number; p:ParametricPoint; q:ParametricPoint; deviation:number;
  xMin:number;xMax:number;yMin:number;yMax:number };
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const at=(c:Cell,u:number)=>({x:c.p.x+(c.q.x-c.p.x)*u,y:c.p.y+(c.q.y-c.p.y)*u});
const fraction=(c:Cell,p:ParametricPoint)=>{
  const d=parametricSubtract(c.q,c.p), n=parametricNorm(d);
  return n>0?clamp(parametricDot(parametricSubtract(p,c.p),parametricScale(d,1/n))/n):0;
};
function closest(a:Cell,b:Cell):{u:number;v:number;distance:number;intersects:boolean}{
  const u=parametricSubtract(a.q,a.p),v=parametricSubtract(b.q,b.p),d=parametricSubtract(b.p,a.p);
  const det=parametricDet(u,v);
  if(det!==0&&Number.isFinite(det)){
    const s=parametricDet(d,v)/det,t=parametricDet(d,u)/det;
    if(s>=0&&s<=1&&t>=0&&t<=1)return {u:s,v:t,distance:0,intersects:true};
  }
  const options=[[0,fraction(b,a.p)],[1,fraction(b,a.q)],[fraction(a,b.p),0],[fraction(a,b.q),1]];
  let best={u:0,v:0,distance:Infinity,intersects:false};
  for(const [s,t] of options){const distance=parametricNorm(parametricSubtract(at(a,s!),at(b,t!)));
    if(distance<best.distance)best={u:s!,v:t!,distance,intersects:false};}
  return best;
}

/** Fixed-source near-contact search (no viewport, scale or pixel dependency).
 * Expanded boxes use observed chord deviations, NOT guaranteed interval enclosures.
 * The uniform split plus off-grid probes may miss narrow contacts. */
export function findParametricPairCandidates(e:BoundedParametricEvaluator,tolerance:number):ParametricPairScan {
  if(!Number.isFinite(tolerance)||tolerance<=0)throw new RangeError("Invalid coordinate tolerance.");
  const n=96,{interval,span}=e,diagnostics=new Set<string>(),cells:Cell[]=[];
  const start=interval.includeMin?interval.min:interval.min+span*1e-8;
  const end=interval.includeMax?interval.max:interval.max-span*1e-8;
  const knots=Array.from({length:n+1},(_,i)=>i===n?end:start+(end-start)*i/n);
  let magnitude=0,extent=0,reference:ParametricPoint|null=null;
  const observe=(p:ParametricPoint)=>{reference??=p;magnitude=Math.max(magnitude,Math.abs(p.x),Math.abs(p.y));extent=Math.max(extent,parametricNorm(parametricSubtract(p,reference)));};
  for(let i=0;i<n&&!e.stoppedBy&&!e.cancelled;i++){
    const min=knots[i]!,max=knots[i+1]!;
    if(!e.domainIsSafe(min,max)){diagnostics.add("possible-domain-boundary");continue;}
    const p=e.point(min),q=e.point(max);if(!p||!q){diagnostics.add("sampling-incomplete");continue;}
    observe(p);observe(q);
    let deviation=0,valid=true;
    for(const f of [.5,.3819660112501051]){
      const r=e.point(min+(max-min)*f);if(!r){valid=false;break;}observe(r);
      deviation=Math.max(deviation,parametricNorm(parametricSubtract(r,{x:p.x+(q.x-p.x)*f,y:p.y+(q.y-p.y)*f})));
    }
    if(!valid||!Number.isFinite(deviation)){diagnostics.add("sampling-incomplete");continue;}
    cells.push({i,min,max,p,q,deviation,xMin:Math.min(p.x,q.x),xMax:Math.max(p.x,q.x),yMin:Math.min(p.y,q.y),yMax:Math.max(p.y,q.y)});
  }
  if(e.stoppedBy||e.cancelled)diagnostics.add("work-limit");
  const scale=extent||1,precision=64*Number.EPSILON*Math.max(magnitude,scale);
  if(!Number.isFinite(scale)||!Number.isFinite(precision)||precision>tolerance)diagnostics.add("precision-floor");
  const parameterEpsilon=Math.max(span*1e-9,16*Number.EPSILON*Math.max(Math.abs(start),Math.abs(end)));
  const startPoint=e.point(start),endPoint=e.point(end),closed=interval.includeMin&&interval.includeMax&&startPoint&&endPoint&&
    parametricNorm(parametricSubtract(startPoint,endPoint))<=Math.min(tolerance,precision);
  const pairs:ParametricPairSeed[]=[];let checks=0;
  const expanded=(c:Cell):ParametricBranchInterval=>{
    const lo=knots[Math.max(0,c.i-1)]!,hi=knots[Math.min(n,c.i+2)]!;
    return e.domainIsSafe(lo,hi)?{min:lo,max:hi}:{min:c.min,max:c.max};
  };
  scan:for(let i=0;i<cells.length;i++)for(let j=i+1;j<cells.length;j++){
    if(++checks>128000||e.cancelled){diagnostics.add("work-limit");break scan;}
    const a=cells[i]!,b=cells[j]!;
    // Avoid trivial shared vertices; very narrow loops can be missed at this stage.
    if(b.i-a.i<2)continue;
    const margin=Math.max(tolerance,precision,2*(a.deviation+b.deviation));
    if(a.xMax+margin<b.xMin||b.xMax+margin<a.xMin||a.yMax+margin<b.yMin||b.yMax+margin<a.yMin)continue;
    const seed=closest(a,b);if(!Number.isFinite(seed.distance)||seed.distance>margin)continue;
    const firstParameter=a.min+(a.max-a.min)*seed.u,secondParameter=b.min+(b.max-b.min)*seed.v;
    if(secondParameter-firstParameter<=parameterEpsilon)continue;
    if(closed&&firstParameter-start<=parameterEpsilon&&end-secondParameter<=parameterEpsilon)continue;
    const first=expanded(a),second=expanded(b);
    // Keep distinct branch search cells; overlapping expanded neighborhoods would permit the trivial diagonal.
    pairs.push({first:first.max<second.min?first:{min:a.min,max:a.max},
      second:first.max<second.min?second:{min:b.min,max:b.max},firstParameter,secondParameter,
      chordDistance:seed.distance,chordIntersects:seed.intersects});
  }
  pairs.sort((a,b)=>a.chordDistance-b.chordDistance||a.firstParameter-b.firstParameter||a.secondParameter-b.secondParameter);
  // Retain distinct seeds at a fraction of a cell width, allowing multiple nearby roots to survive.
  const retained:ParametricPairSeed[]=[];
  for(const p of pairs){if(retained.some(q=>Math.abs(p.firstParameter-q.firstParameter)<span/n*.25&&Math.abs(p.secondParameter-q.secondParameter)<span/n*.25))continue;
    if(retained.length>=128){diagnostics.add("candidate-limit");break;}retained.push(p);}
  if(cells.length<n&&!diagnostics.size)diagnostics.add("sampling-incomplete");
  return {candidates:retained,status:diagnostics.size?"incomplete":"complete",diagnostics:[...diagnostics],cells:cells.length,pairs:checks,coordinateScale:scale};
}
