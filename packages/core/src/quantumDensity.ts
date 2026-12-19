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

function dimensions(n:number,a:number){
  if(!Number.isInteger(a)||a<2||a>=n||n%a!==0)
    throw Error("Choose a factorization dA × dB of the state dimension with both factors at least two.");
  return n/a;
}

/** Basis |a,b⟩ at index a·dB+b. Sum matched indices of the subsystem being discarded. */
export function reduceDensity(raw:unknown,dA:number){
  const joint=inspectDensity(raw),rho=joint.matrix;
  const dB=dimensions(rho.length,dA);
  const a=inspectDensity(grid(dA,(i,j)=>sum(dB,k=>rho[i*dB+k][j*dB+k])));
  const b=inspectDensity(grid(dB,(i,j)=>sum(dA,k=>rho[k*dB+i][k*dB+j])));
  const mutualInformation=a.entropy+b.entropy-joint.entropy;
  if(mutualInformation < -1e-10)throw Error("Reduced states violate entropy subadditivity.");
  return {joint,a,b,dA,dB,mutualInformation:Math.max(0,mutualInformation)};
}

/** Numerical partial transpose on B. A zero negativity does not establish separability in general. */
export function densityEntanglement(raw:unknown,dA:number){
  const {matrix}=inspectDensity(raw),n=matrix.length,dB=dimensions(n,dA);
  const transpose=grid(n,(i,j)=>matrix[i-i%dB+j%dB][j-j%dB+i%dB]);
  const {values,residual}=hermitianSpectrum(transpose);
  const negativity=values.reduce((s,v)=>s+Math.max(0,-v),0);
  const logNegativity=Math.log2(1+2*negativity);
  const negative=values[0]<-tolerance;
  const sufficient=Math.min(dA,dB)===2&&Math.max(dA,dB)<=3;
  const verdict=negative?"Entangled":sufficient?"Consistent with separability":"Inconclusive";
  return {transpose,values,negativity,logNegativity,negative,sufficient,tolerance,residual,verdict};
}
