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
