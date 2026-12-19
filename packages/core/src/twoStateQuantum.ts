import {requireBoundedMathData} from "./mathematicalCertificate";

export type Amplitude=[number,number];
export type TwoState=[Amplitude,Amplitude];
export type TwoStateInput={
  version:1; basis:["0","1"]; units:"dimensionless"; hbar:1;
  matrix:[TwoState,TwoState]; initial:TwoState; times:number[];
};
export function pauliXStudy():TwoStateInput{
  return {version:1,basis:["0","1"],units:"dimensionless",hbar:1,
    matrix:[[[0,0],[1,0]],[[1,0],[0,0]]],initial:[[1,0],[0,0]],
    times:Array.from({length:17},(_,i)=>i*Math.PI/8)};
}
const pair=(z:unknown):z is Amplitude=>Array.isArray(z)&&z.length===2&&
  [z[0],z[1]].every(x=>Number.isFinite(x)&&Math.abs(x)<=8);
const vector=(v:unknown):v is TwoState=>Array.isArray(v)&&v.length===2&&pair(v[0])&&pair(v[1]);
const norm2=([x,y]:Amplitude)=>x*x+y*y;

export function readTwoState(raw:unknown):TwoStateInput{
  requireBoundedMathData(raw);
  const x=raw as TwoStateInput;
  if(!x||Object.keys(x).sort().join()!=="basis,hbar,initial,matrix,times,units,version"||
    x.version!==1||x.units!=="dimensionless"||x.hbar!==1||JSON.stringify(x.basis)!=='["0","1"]')
    throw Error("Expected ordered basis |0⟩, |1⟩ and dimensionless ℏ = 1.");
  if(!Array.isArray(x.matrix)||x.matrix.length!==2||!vector(x.matrix[0])||!vector(x.matrix[1]))
    throw Error("Expected bounded 2 × 2 complex matrix.");
  const [[a,b],[c,d]]=x.matrix;
  if(a[1]!==0||d[1]!==0||b[0]!==c[0]||b[1]!==-c[1])throw Error("Hamiltonian must be Hermitian.");
  if(!vector(x.initial)||Math.abs(norm2(x.initial[0])+norm2(x.initial[1])-1)>1e-12)
    throw Error("Normalize the initial state.");
  if(!Array.isArray(x.times)||x.times.length<2||x.times.length>257||x.times[0]!==0||
    x.times.some((t,i)=>!Number.isFinite(t)||t>32||(i>0&&t<=x.times[i-1])))
    throw Error("Use 2–257 increasing times from zero through at most 32.");
  return structuredClone(x);
}

// Decompose the Hamiltonian as centre I + x σx + y σy + z σz.
export function twoStateSpectrum(raw:unknown){
  const input=readTwoState(raw);
  const [[a],[b,d]]=input.matrix;
  const centre=(a[0]+d[0])/2,z=(a[0]-d[0])/2,x=b[0],y=b[1];
  const radius=Math.hypot(x,y,z);
  return {input,centre,x,y,z,radius,energies:[centre-radius,centre+radius],gap:2*radius};
}
