import type {GeometryAnalyticSurfaceDefinition} from "./exactSurfaceAnalysis";
type UV=[number,number];type Point=[number,number,number];
export type SmoothSourcePath={points:Point[];parameters:UV[];length:number;refinementChange:number;evaluations:number;residual:number};
const dot=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+v*b[i],0);
const norm=(a:readonly number[])=>Math.hypot(...a);
const g3=[[.1127016653792583,5/18],[.5,4/9],[.8872983346207417,5/18]];
const g5=[[.046910077030668, .118463442528095],[.230765344947158,.239314335249683],[.5,.284444444444444],[.769234655052842,.239314335249683],[.953089922969332,.118463442528095]];
/** Bounded local energy minimization on the actual source chart; no global shortest-path certificate. */
export function refineSmoothSourceGeodesic(d:GeometryAnalyticSurfaceDefinition,start:UV,target:UV,detail:"balanced"|"fine"="balanced",seed?:UV[]):SmoothSourcePath{
  if(d.trims.length)throw new Error("Smooth refinement needs an untrimmed source chart; represented trims use the triangle solver.");
  if(d.capabilities.first!=="exact"||d.capabilities.second!=="exact")throw new Error("Smooth refinement needs qualified first and second source derivatives.");
  const domains=[d.domain.u,d.domain.v],spans=domains.map(p=>p.max-p.min);
  if(!spans.every(v=>Number.isFinite(v)&&v>0)||![...start,...target].every(Number.isFinite))throw new Error("Invalid smooth-source parameter domain or endpoints.");
  const canonical=(q:UV)=>q.map((v,i)=>domains[i].min+(domains[i].periodic?((v%1)+1)%1:v)*spans[i]) as UV;
  const normalized=(uv:UV)=>uv.map((v,i)=>(v-domains[i].min)/spans[i]) as UV;
  const a=normalized(start),b=normalized(target);
  if([a,b].some(q=>q.some((v,i)=>!domains[i].periodic&&(v<0||v>1))))throw new Error("The picked source projection lies outside its finite chart.");
  if([a,b].some(q=>q.some((v,i)=>domains[i].singularBoundaries?.some(side=>Math.abs(v-(side==="min"?0:1))<1e-9))))throw new Error("Smooth refinement cannot qualify a singular chart endpoint; use the triangle solver.");
  let evaluations=0;const limit=detail==="fine"?400000:220000;
  const checked=(v:readonly number[])=>{if(v.length!==3||!v.every(Number.isFinite))throw new Error("Source derivatives or positions are not finite.");return [...v];};
  let scale=0;
  for(let i=0;i<5;i++){const q=a.map((v,k)=>v+(b[k]-v)*i/4) as UV,uv=canonical(q);scale=Math.max(scale,norm(checked(d.derivativeU(...uv)))*spans[0],norm(checked(d.derivativeV(...uv)))*spans[1]);}
  if(!(scale>0&&Number.isFinite(scale)))throw new Error("The source metric is degenerate.");
  for(let axis=0;axis<2;axis++)if(domains[axis].periodic){
    for(let i=0;i<5;i++){const p:UV=[d.domain.u.min+spans[0]*i/4,d.domain.v.min+spans[1]*i/4],q=[...p] as UV;p[axis]=domains[axis].min;q[axis]=domains[axis].max;
      if(norm(checked(d.evaluate(...p)).map((v,k)=>(v-checked(d.evaluate(...q))[k])/scale))>1e-8)throw new Error("The declared periodic source seam does not close.");}
  }
  const derivatives=(q:UV)=>{
    if(++evaluations>limit)throw new Error("Smooth-source refinement reached its workload limit.");
    const uv=canonical(q),times=(v:readonly number[],factor:number)=>checked(v).map(x=>x*factor/scale);
    const u=times(d.derivativeU(...uv),spans[0]),v=times(d.derivativeV(...uv),spans[1]),E=dot(u,u),G=dot(v,v),F=dot(u,v);
    if(!(E>0&&G>0&&E*G-F*F>E*G*1e-14))throw new Error("Smooth refinement encountered a singular or ill-conditioned chart.");
    return{u,v,uu:times(d.derivativeUU(...uv),spans[0]**2),uv:times(d.derivativeUV(...uv),spans[0]*spans[1]),vv:times(d.derivativeVV(...uv),spans[1]**2)};
  };
  const evaluate=(path:UV[])=>{
    const n=path.length-1,gradient=Array.from({length:path.length},()=>[0,0]);let energy=0;
    for(let i=0;i<n;i++){
      const p=path[i],q=path[i+1],du=q[0]-p[0],dv=q[1]-p[1];
      for(const [t,w]of g3){const m=derivatives([p[0]+t*du,p[1]+t*dv]),velocity=m.u.map((v,k)=>v*du+m.v[k]*dv),h=[m.uu.map((v,k)=>v*du+m.uv[k]*dv),m.uv.map((v,k)=>v*du+m.vv[k]*dv)];
        energy+=w*dot(velocity,velocity)*n;
        for(let axis=0;axis<2;axis++){const tangent=axis===0?m.u:m.v;
          gradient[i][axis]+=2*w*n*dot(velocity,tangent.map((v,k)=>-v+(1-t)*h[axis][k]));
          gradient[i+1][axis]+=2*w*n*dot(velocity,tangent.map((v,k)=>v+t*h[axis][k]));}}
    }
    if(!Number.isFinite(energy)||!gradient.flat().every(Number.isFinite))throw new Error("Smooth refinement exceeded its finite numerical range.");
    return{energy,g:gradient.slice(1,-1).flat()};
  };
  const optimize=(initial:UV[],iterations:number)=>{
    const first=initial[0],last=initial.at(-1)!,n=initial.length-1;
    const unpack=(x:number[])=>[first,...Array.from({length:n-1},(_,i)=>[x[2*i],x[2*i+1]] as UV),last];
    let x=initial.slice(1,-1).flat(),state=evaluate(unpack(x));const history:{s:number[];y:number[];rho:number}[]=[];
    const projected=(g:number[])=>g.map((v,i)=>!domains[i%2].periodic&&(x[i]<=0&&v>0||x[i]>=1&&v<0)?0:v);
    for(let iteration=0;iteration<iterations;iteration++){
      const pg=projected(state.g),residual=Math.max(...pg.map(Math.abs))*n;
      if(residual<.002)return{path:unpack(x),energy:state.energy,residual,converged:true};
      let direction=[...pg];const alpha:number[]=[];
      for(let j=history.length-1;j>=0;j--){const h=history[j],v=h.rho*dot(h.s,direction);alpha[j]=v;direction=direction.map((x,i)=>x-v*h.y[i]);}
      const tail=history.at(-1),gamma=tail?dot(tail.s,tail.y)/dot(tail.y,tail.y):1;
      direction=direction.map(v=>v*gamma);
      history.forEach((h,j)=>{const beta=h.rho*dot(h.y,direction);direction=direction.map((v,i)=>v+h.s[i]*(alpha[j]-beta));});
      direction=direction.map(v=>-v);if(dot(direction,pg)>=0)direction=pg.map(v=>-v);
      let step=Math.min(1,.125/Math.max(...direction.map(Math.abs))),accepted=false;
      for(let trial=0;trial<20;trial++,step*=.5){
        const candidate=x.map((v,i)=>{const q=v+step*direction[i];return domains[i%2].periodic?q:Math.max(0,Math.min(1,q));}),delta=candidate.map((v,i)=>v-x[i]);
        if(dot(state.g,delta)>=0)continue;const next=evaluate(unpack(candidate));
        if(next.energy>state.energy+1e-4*dot(state.g,delta))continue;
        const y=next.g.map((v,i)=>v-state.g[i]),sy=dot(delta,y);
        if(sy>1e-12*norm(delta)*norm(y)){history.push({s:delta,y,rho:1/sy});if(history.length>8)history.shift();}
        x=candidate;state=next;accepted=true;break;
      }
      if(!accepted)break;
    }
    return{path:unpack(x),energy:state.energy,residual:Math.max(...projected(state.g).map(Math.abs))*n,converged:false};
  };
  const resample=(path:UV[],n:number)=>Array.from({length:n+1},(_,i)=>{const t=i*(path.length-1)/n,j=Math.min(path.length-2,Math.floor(t)),f=t-j;return path[j].map((v,k)=>v*(1-f)+path[j+1][k]*f) as UV;});
  const candidates:UV[][]=[];
  const shifts=domains.map(p=>p.periodic?[-1,0,1]:[0]);
  for(const u of shifts[0])for(const v of shifts[1]){const end=b.map((value,i)=>value+(domains[i].periodic?Math.round(a[i]-value):0)+[u,v][i]) as UV;candidates.push(Array.from({length:17},(_,i)=>a.map((value,k)=>value+(end[k]-value)*i/16) as UV));}
  if(seed&&seed.length>=2){const q=seed.map(normalized);q[0]=[...a];for(let i=1;i<q.length;i++)for(let k=0;k<2;k++)if(domains[k].periodic)q[i][k]+=Math.round(q[i-1][k]-q[i][k]);q[q.length-1]=b.map((v,k)=>v+(domains[k].periodic?Math.round(q.at(-1)![k]-v):0)) as UV;candidates.unshift(resample(q,16));}
  let best:ReturnType<typeof optimize>|null=null;
  let lastError:unknown;
  for(const candidate of candidates){try{const solved=optimize(candidate,100);if(!best||solved.energy<best.energy)best=solved;}catch(error){lastError=error;}}
  if(!best)throw lastError??new Error("No regular local source path was found.");
  const coarse=best!,fine=optimize(resample(coarse.path,detail==="fine"?64:32),350);
  if(!fine.converged)throw new Error("Smooth-source path refinement did not converge; the sampled surface path is retained.");
  const length=(path:UV[],quadrature:number[][])=>{
    let sum=0;for(let i=1;i<path.length;i++){const p=path[i-1],q=path[i],du=q[0]-p[0],dv=q[1]-p[1];for(const [t,w]of quadrature){const m=derivatives([p[0]+t*du,p[1]+t*dv]);sum+=w*norm(m.u.map((v,k)=>v*du+m.v[k]*dv));}}return sum*scale;
  };
  const resultLength=length(fine.path,g5),change=Math.max(Math.abs(resultLength-length(coarse.path,g5)),Math.abs(resultLength-length(fine.path,g3)));
  const parameters=fine.path.map(canonical),points=parameters.map(uv=>checked(d.evaluate(...uv)) as Point);
  const chords=points.slice(1).reduce((sum,p,i)=>sum+norm(p.map((v,k)=>(v-points[i][k])/scale)),0)*scale;
  if(resultLength<chords-1e-8*Math.max(resultLength,chords))throw new Error("Source arc-length sampling did not resolve the displayed path.");
  if(!Number.isFinite(resultLength)||!Number.isFinite(change))throw new Error("The refined source path length is not finite.");
  return{points,parameters,length:resultLength,refinementChange:change,evaluations,residual:fine.residual};
}
