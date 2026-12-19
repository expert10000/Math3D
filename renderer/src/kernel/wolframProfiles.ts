import {canonicalJsonStringify as json,requireBoundedMathData} from "@math3d/core";
import {boxExample,optimizationStudy} from "./nativeExplorer";
import {referenceRow} from "./wolframEvolution";

export const independentProfiles=["contour","transform","optimum","statistics"] as const;
export type IndependentProfile=typeof independentProfiles[number];
function contour(){
  const orientation=[1,-1];
  const native=orientation.flatMap(sign=>{
    // Integrate dz/z over consecutive chords with midpoint evaluation.
    const n=8192;
    let re=0,im=0;
    for(let i=0;i<n;i++){
      const a=sign*2*Math.PI*i/n,b=sign*2*Math.PI*(i+1)/n;
      const dx=Math.cos(b)-Math.cos(a),dy=Math.sin(b)-Math.sin(a);
      const x=Math.cos(a)+dx/2,y=Math.sin(a)+dy/2,d=x*x+y*y;
      re+=(dx*x+dy*y)/d;im+=(dy*x-dx*y)/d;
    }
    return [re,im];
  });
  return {header:{path:"unit circle",function:"1/z",orientation},native,
    labels:["CCW real","CCW imaginary","CW real","CW imaginary"],tolerance:4e-7,
    exact:[0,2*Math.PI,0,-2*Math.PI]};
}
function transform(){
  const frequencies=[-1,0,1,2],labels:string[]=[],exact:number[]=[];
  // FourierParameters -> {1,-1}: no prefactor, negative angular frequency.
  const native=frequencies.flatMap(w=>{
    const n=4096,h=24/n;
    let re=0,im=0;
    for(let i=0;i<=n;i++){
      const x=-11+i*h,f=Math.exp(-((x-1)**2)/2)*(i===0||i===n?1:i%2?4:2);
      re+=f*Math.cos(w*x);im-=f*Math.sin(w*x);
    }
    const a=Math.sqrt(2*Math.PI)*Math.exp(-w*w/2);
    exact.push(a*Math.cos(w),-a*Math.sin(w));
    labels.push("Real at ω = "+w,"Imaginary at ω = "+w);
    return [h*re/3,h*im/3];
  });
  return {header:{function:"exp(-(x-1)^2/2)",parameters:[1,-1],frequencies},native,labels,tolerance:1e-11,exact};
}
function optimum(){
  const objective="(x-3)^2+2*(y+1)^2",lower=[0,-2],upper=[2,2];
  const r=optimizationStudy({...boxExample,objective,lower:lower.join(","),upper:upper.join(","),initial:"0,0"});
  if(r.status!=="converged"||!r.finalPoint?.feasible||r.finalPoint.projectedGradientNorm!>1e-8)
    throw Error("Native optimum unresolved.");
  return {header:{objective,lower,upper},native:[...r.finalPoint.point,r.finalPoint.value],
    labels:["Minimizer x","Minimizer y","Minimum"],tolerance:1e-8,exact:[2,-1,1]};
}
function statistics(){
  const seed=17,samples:number[]=[];
  let s=seed,mean=0,m2=0;
  for(let i=1;i<=16;i++){
    s=(37*s+11)%101;samples.push(s);
    const delta=s-mean;mean+=delta/i;m2+=delta*(s-mean);
  }
  const sorted=[...samples].sort((a,b)=>a-b);
  const native=[mean,m2/15,(sorted[7]+sorted[8])/2];
  return {header:{seed,samples,recurrence:"(37s+11) mod 101",ddof:1},native,labels:["Mean","Sample variance","Median"],
    tolerance:1e-10,exact:native};
}
export function compareProfile(profile:IndependentProfile,raw:unknown){
  requireBoundedMathData(raw);
  if(!independentProfiles.includes(profile))throw Error("Unknown profile.");
  const {values,...header}=raw as {values:number[]};
  const spec={contour,transform,optimum,statistics}[profile]();
  if(json(header)!==json({version:1,digits:15,profile,...spec.header})||!Array.isArray(values)||values.length!==spec.native.length)
    throw Error("Profile conventions, sample data or precision do not match.");
  const rows=spec.native.map((value,i)=>{
    const row=referenceRow(spec.labels[i],value,values[i],spec.tolerance);
    return {...row,passes:row.passes&&Math.abs(values[i]-spec.exact[i])<1e-10};
  });
  return {wire:raw,rows,passes:rows.every(r=>r.passes),arithmetic:"binary64"};
}
