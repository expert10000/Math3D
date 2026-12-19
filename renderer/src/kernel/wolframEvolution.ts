import {canonicalJsonStringify as json,requireBoundedMathData,sampleOdeSegment} from "@math3d/core";
import {oscillator,odeStudy} from "./nativeExplorer";

const times=[0,.25,.5,1,2],fractions=[0,.25,.5,.75,1];
export type Evolution="oscillator"|"heat";
export function referenceRow(quantity:string,native:number,wolfram:number,tolerance:number){
  if(!Number.isFinite(native)||!Number.isFinite(wolfram))throw Error("Nonfinite "+quantity);
  const error=Math.abs(native-wolfram);
  return {quantity,native,wolfram,error,tolerance,passes:error<=tolerance};
}

// Explicit heat stepping on [0,pi] with homogeneous endpoints.
// dt/dx² < 1/2 and each observation falls on an integer step.
function heatSamples(){
  const n=128,steps=4096,ratio=(n/Math.PI)**2/steps;
  let u=Float64Array.from({length:n+1},(_,i)=>i===n?0:Math.sin(Math.PI*i/n)),v=new Float64Array(n+1);
  let k=0;
  return times.map(t=>{
    for(;k<t*steps;k++){
      for(let j=1;j<n;j++)v[j]=u[j]+ratio*(u[j+1]-2*u[j]+u[j-1]);
      [v,u]=[u,v];
    }
    return fractions.map(f=>u[n*f]);
  });
}
function oscillatorSamples(){
  const run=odeStudy({...oscillator,end:"2",tol:"1e-10"});
  if(run.status!=="completed")throw Error("Incomplete oscillator trajectory.");
  return times.map(t=>{
    const segment=run.segments?.find(s=>s.from<=t&&s.to>=t);
    if(!segment)throw Error("Trajectory does not cover observation.");
    return sampleOdeSegment(segment,t);
  });
}

export function compareEvolution(profile:Evolution,raw:unknown){
  requireBoundedMathData(raw);
  if(profile!=="oscillator"&&profile!=="heat")throw Error("Unknown evolution profile.");
  const {values,...header}=raw as {values:number[][]};
  const heat=profile==="heat";
  const expected={version:1,profile,times,digits:15,...(heat?
    {fractions,interval:"0..pi",boundary:[0,0],initial:"sin(x)",diffusivity:1}:{initial:[1,0]})};
  if(json(header)!==json(expected)||!Array.isArray(values)||values.length!==times.length)
    throw Error("Wrong conditions, observation times or precision.");
  const samples=heat?heatSamples():oscillatorSamples();
  const rows=samples.flatMap((sample,i)=>{
    const t=times[i];
    if(!Array.isArray(values[i])||values[i].length!==sample.length)throw Error("Wrong sample shape.");
    return sample.map((value,j)=>{
      const reference=heat?Math.exp(-t)*Math.sin(Math.PI*fractions[j]):[Math.cos(t),-Math.sin(t)][j];
      const quantity=(heat?"x/π = "+fractions[j]:j?"velocity":"position")+" at t = "+t;
      const row=referenceRow(quantity,value,values[i][j],heat?4e-5:1e-7);
      const referenceError=Math.abs(row.wolfram-reference);
      return {...row,reference,referenceError,passes:row.passes&&referenceError<=1e-13};
    });
  });
  return {wire:raw,rows,passes:rows.every(r=>r.passes),arithmetic:"binary64",
    method:heat?"FTCS · 128 intervals · dt = 1/4096":"Adaptive RK4 · cubic Hermite"};
}
