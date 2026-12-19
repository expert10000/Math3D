import {inspectDensity} from "./quantumDensity";
import type {SpectralScalar} from "./spectralDynamics";

export const tomographyAxes=["X","Y","Z"] as const;
export type PauliCounts={plus:number;minus:number};
const maxShots=100000;
function checkShots(n:number){
  if(!Number.isInteger(n)||n<1||n>maxShots)
    throw Error("Use 1 to 100000 measurements per axis.");
}

/** Trace out every other bit. Qubit zero is the most significant bit. */
export function qubitMarginal(input:unknown,target:number){
  const {matrix}=inspectDensity(input);
  const bits=Math.log2(matrix.length);
  if(!Number.isInteger(bits)||!Number.isInteger(target)||target<0||target>=bits)
    throw Error("Choose an existing qubit in a 2, 4, 8 or 16 component state.");
  const mask=1<<(bits-1-target);
  function entry(a:number,b:number):SpectralScalar{
    let re=0,im=0;
    for(let i=0;i<matrix.length;i++)if(!(i&mask)){
      const [x,y]=matrix[i+a*mask][i+b*mask];
      re+=x;im+=y;
    }
    return [re,im];
  }
  const state=inspectDensity([[entry(0,0),entry(0,1)],[entry(1,0),entry(1,1)]]);
  const m=state.matrix;
  const vector=[2*m[0][1][0],-2*m[0][1][1],m[0][0][0]-m[1][1][0]];
  return {state,vector};
}

// Mulberry32 is used for reproducible simulation only. Each shot draws from
// the same prepared state, without carrying collapse into the next basis.
export function sampleQubit(input:unknown,target:number,shots:number,seed:number){
  checkShots(shots);
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error("Seed must be an integer from 0 to 4294967295.");
  const reference=qubitMarginal(input,target);
  let stream=seed;
  function uniform(){
    stream=(stream+0x6d2b79f5)>>>0;
    let x=Math.imul(stream^(stream>>>15),stream|1);
    x^=x+Math.imul(x^(x>>>7),x|61);
    return ((x^(x>>>14))>>>0)/4294967296;
  }
  const counts=reference.vector.map(v=>{
    const p=Math.min(1,Math.max(0,(1+v)/2));
    let plus=0;
    for(let i=0;i<shots;i++)if(uniform()<p)plus++;
    return {plus,minus:shots-plus};
  });
  return {reference,counts,seed,shots,target};
}

/** Unweighted least squares in Bloch coordinates, including for unequal budgets. */
export function reconstructQubit(counts:readonly PauliCounts[]){
  if(!Array.isArray(counts)||counts.length!==3)throw Error("Supply X, Y and Z counts in order.");
  const totals=tomographyAxes.map((axis,i)=>{
    const row=counts[i];
    if(!row||!Number.isInteger(row.plus)||row.plus<0||!Number.isInteger(row.minus)||row.minus<0)
      throw Error(axis+" counts must be nonnegative integers.");
    const n=row.plus+row.minus;
    checkShots(n);
    return n;
  });
  const raw=totals.map((n,i)=>(counts[i].plus-counts[i].minus)/n);
  const length=Math.hypot(...raw);
  const vector=raw.map(x=>x/Math.max(1,length));
  const [x,y,z]=vector;
  const state=inspectDensity([[(1+z)/2,[x/2,-y/2]],[[x/2,y/2],(1-z)/2]]);
  return {raw,length,vector,state,totals,correction:Math.max(0,length-1)};
}

/** Simultaneous Hoeffding intervals for independent ±1 observations per basis.
 * Projection onto the unit ball cannot increase distance to a physical state.
 * Trace distance between qubits is half the Euclidean Bloch distance. */
export function assessTomography(counts:readonly PauliCounts[],confidence=.95,reference?:unknown){
  if(!Number.isFinite(confidence)||confidence<.9||confidence>.999)
    throw Error("Choose a confidence between 90% and 99.9%.");
  const fit=reconstructQubit(counts);
  const widths=fit.totals.map(n=>Math.sqrt(2*Math.log(6/(1-confidence))/n));
  const intervals=widths.map((w,i)=>({low:Math.max(-1,fit.raw[i]-w),high:Math.min(1,fit.raw[i]+w)}));
  const bound=Math.min(1,Math.hypot(...widths)/2);
  if(reference===undefined)return {fit,confidence,intervals,bound,comparison:null};
  if(!Array.isArray(reference)||reference.length!==2)throw Error("Compare against one qubit.");
  const {vector}=qubitMarginal(reference,0);
  const d=Math.hypot(...vector.map((a,i)=>a-fit.vector[i]))/2;
  const dot=vector.reduce((s,a,i)=>s+a*fit.vector[i],0);
  const mixed=(v:number[])=>Math.max(0,1-v.reduce((s,x)=>s+x*x,0));
  // Projection fixes the smaller eigenvalue to zero. Recomputing it from
  // rounded components before taking a square root loses about eight digits.
  const cross=fit.length>=1?0:Math.sqrt(mixed(vector)*mixed(fit.vector));
  const fidelity=(1+dot+cross)/2;
  return {fit,confidence,intervals,bound,comparison:{
    vector,distance:Math.min(1,d),fidelity:Math.min(1,Math.max(0,fidelity))
  }};
}
