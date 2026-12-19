import {requireBoundedMathData} from "./mathematicalCertificate";
import {hermitianSpectrum, type SpectralScalar as Z} from "./spectralDynamics";

type Matrix=Z[][];
const grid=(n:number,entry:(i:number,j:number)=>Z):Matrix=>
  Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>entry(i,j)));
const tolerance=1e-12;
const trace=(a:Matrix)=>a.reduce((s,row,i)=>s+row[i][0],0);
const sum=(n:number,entry:(k:number)=>Z):Z=>{
  let re=0,im=0;
  for(let k=0;k<n;k++){const z=entry(k);re+=z[0];im+=z[1];}
  return [re,im];
};

/** Validate the physical state before interpreting diagonal entries as probabilities. */
export function inspectDensity(raw:unknown){
  const {matrix,values,residual}=hermitianSpectrum(raw);
  const total=trace(matrix);
  if(Math.abs(total-1)>tolerance)throw Error("Density matrix must have trace one.");
  if(values[0]<-tolerance)throw Error("Density matrix must be positive semidefinite.");
  const probabilities=matrix.map((row,i)=>Math.min(1,Math.max(0,row[i][0])));
  const purity=matrix.flat().reduce((s,[x,y])=>s+x*x+y*y,0);
  const spectrum=values.map(v=>Math.max(0,Math.min(1,v)));
  const entropy=spectrum.reduce((s,p)=>p>0?s-p*Math.log2(p):s,0);
  return {matrix,trace:total,probabilities,purity,spectrum,entropy,residual};
}

/** Mix |ψ⟩⟨ψ| with the maximally mixed state. The supplied amplitudes are never silently normalized. */
export function densityFromState(raw:unknown,noise=0){
  requireBoundedMathData(raw);
  if(!Array.isArray(raw)||!raw.length||raw.length>16)throw Error("Use 1–16 amplitudes.");
  if(!Number.isFinite(noise)||noise<0||noise>1)throw Error("Noise fraction must lie in [0,1].");
  const state=Array.from(raw,(v):Z=>{
    if(typeof v==="number")return [v,0];
    if(!Array.isArray(v)||v.length!==2||!v.every(Number.isFinite))throw Error("Invalid amplitude.");
    return [v[0],v[1]];
  });
  const n=state.length;
  if(Math.abs(Math.hypot(...state.flat())**2-1)>tolerance)throw Error("Amplitudes must have unit norm.");
  return inspectDensity(grid(n,(i,j)=>{
    const [x,y]=state[i],[u,v]=state[j];
    return [(1-noise)*(x*u+y*v)+(i===j?noise/n:0),(1-noise)*(y*u-x*v)];
  }));
}
