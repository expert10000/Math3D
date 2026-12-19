import {hermitianSpectrum} from "./spectralDynamics";
import {inspectDensity,densityEntanglement} from "./quantumDensity";
import {tomographyAxes} from "./qubitTomography";
import {type Matrix,conj,hermitian,identity,mul,pauli,shotStream,sum} from "./qubitTools";

export const pairSettings=["XX","XY","XZ","YX","YY","YZ","ZX","ZY","ZZ"] as const;
export const pairOutcomes=["++","+-","-+","--"] as const;

/** Keep A then B in that order, even when their bit positions are reversed. */
export function pairMarginal(input:unknown,a:number,b:number){
  const {matrix}=inspectDensity(input);
  const bits=Math.log2(matrix.length);
  if(!Number.isInteger(bits)||a===b||![a,b].every(q=>Number.isInteger(q)&&q>=0&&q<bits))
    throw Error("Select two different qubits in a 4, 8 or 16 component state.");
  const ma=1<<(bits-a-1),mb=1<<(bits-b-1);
  const base=[0,mb,ma,ma|mb];
  const rest=matrix.map((_,k)=>k).filter(k=>(k&(ma|mb))===0);
  return inspectDensity(hermitian(4,(i,j)=>sum(rest.length,k=>matrix[base[i]|rest[k]][base[j]|rest[k]])));
}

const product=(a:Matrix,b:Matrix)=>hermitian(4,(i,j)=>mul(a[i>>1][j>>1],b[i&1][j&1]));
const axes=tomographyAxes.map(axis=>pauli[axis]);
// Ordered expansion coefficients: three on A, three on B, nine joint.
const basis=[...axes.map(x=>product(x,identity)),...axes.map(x=>product(identity,x)),
  ...axes.flatMap(x=>axes.map(y=>product(x,y)))];
function expectation(state:Matrix,observable:Matrix){
  return sum(4,i=>sum(4,j=>mul(state[i][j],observable[j][i])))[0];
}

/** XI, YI, ZI, IX, IY, IZ followed by the row-major correlation tensor. */
export function pairMoments(input:unknown){
  const {matrix}=inspectDensity(input);
  if(matrix.length!==4)throw Error("Expected a two-qubit density matrix.");
  const terms=basis.map(p=>expectation(matrix,p));
  return {alice:terms.slice(0,3),bob:terms.slice(3,6),tensor:[6,9,12].map(i=>terms.slice(i,i+3))};
}

/** Each setting measures both signs on the same copy. Settings use fresh copies. */
export function samplePair(input:unknown,a:number,b:number,shots:number,seed:number){
  if(!Number.isInteger(shots)||shots<1||shots>100000)throw Error("Use 1 to 100000 shots per setting.");
  const uniform=shotStream(seed);
  const reference=pairMarginal(input,a,b);
  const terms=basis.map(p=>expectation(reference.matrix,p));
  const probabilities=pairSettings.map((_,k)=>{
    const x=terms[Math.floor(k/3)],y=terms[3+k%3],xy=terms[6+k];
    const row=pairOutcomes.map((_,i)=>{
      const u=i&2?-1:1,v=i&1?-1:1;
      const p=(1+u*x+v*y+u*v*xy)/4;
      if(p< -1e-11||p>1+1e-11)throw Error("Joint probability outside [0,1].");
      return Math.max(0,Math.min(1,p));
    });
    const total=row.reduce((s,z)=>s+z,0);
    return row.map(p=>p/total);
  });
  const counts=probabilities.map(row=>{
    const result=[0,0,0,0];
    const [p,q,r]=row;
    for(let i=0;i<shots;i++){
      const u=uniform();
      result[u<p?0:u<p+q?1:u<p+q+r?2:3]++;
    }
    return result;
  });
  return {reference,probabilities,counts,shots,seed,a,b};
}

/** Invert observed Pauli coefficients. Pool each local axis over its three
 * partner settings by shot count. Preserve the unphysical linear estimate. */
export function reconstructPair(counts:readonly (readonly number[])[]){
  if(!Array.isArray(counts)||counts.length!==9)throw Error("Supply all nine settings in XX to ZZ order.");
  const sums=Array<number>(15).fill(0),totals=Array<number>(15).fill(0);
  pairSettings.forEach((name,k)=>{
    const row=counts[k];
    if(!Array.isArray(row)||row.length!==4||!pairOutcomes.every((_,j)=>Number.isInteger(row[j])&&row[j]>=0))
      throw Error(name+" needs four nonnegative integer counts.");
    const [pp,pm,mp,mm]=row;
    const n=pp+pm+mp+mm;
    if(n<1||n>100000)throw Error(name+" needs 1 to 100000 shots.");
    const i=Math.floor(k/3),j=3+k%3;
    sums[i]+=pp+pm-mp-mm;
    sums[j]+=pp+mp-pm-mm;
    sums[6+k]=pp+mm-pm-mp;
    totals[i]+=n;totals[j]+=n;totals[6+k]=n;
  });
  const raw=sums.map((v,k)=>v/totals[k]);
  const linear=hermitian(4,(i,j)=>{
    const [re,im]=sum(15,k=>{
      const [x,y]=basis[k][i][j];
      return [x*raw[k],y*raw[k]];
    });
    return [(Number(i===j)+re)/4,im/4];
  });
  const {values,vectors}=hermitianSpectrum(linear);
  // Euclidean projection of sorted eigenvalues onto the probability simplex.
  // Shifting all active eigenvalues equally minimizes the Frobenius distance.
  let threshold=-Infinity,prefix=0;
  for(let n=1;n<=4;n++){
    prefix+=values[4-n];
    threshold=Math.max(threshold,(prefix-1)/n);
  }
  const weights=values.map(x=>Math.max(0,x-threshold));
  const state=inspectDensity(hermitian(4,(i,j)=>sum(4,k=>{
    const [x,y]=mul(vectors[i][k],conj(vectors[j][k]));
    return [weights[k]*x,weights[k]*y];
  })));
  const fitted=basis.map(p=>expectation(state.matrix,p));
  const correction=Math.hypot(...weights.map((w,k)=>w-values[k]));
  return {state,linear,values,totals,raw,fitted,correction};
}

/** One fixed experiment on independent copies. A union bound over 15
 * two-sided Hoeffding intervals does not require independent coefficients.
 * Pauli orthogonality turns their widths into a Frobenius radius. Projection
 * cannot increase it, and partial transpose preserves the Frobenius norm. */
export function assessPair(counts:readonly (readonly number[])[],confidence=.95,reference?:unknown){
  if(!Number.isFinite(confidence)||confidence<.9||confidence>.999)
    throw Error("Choose a confidence between 90% and 99.9%.");
  const fit=reconstructPair(counts);
  const witness=densityEntanglement(fit.state.matrix,2);
  const widths=fit.totals.map(n=>Math.sqrt(2*Math.log(30/(1-confidence))/n));
  const radius=Math.hypot(...widths)/2;
  const upper=witness.values[0]+radius;
  const supported=upper< -witness.tolerance;
  let error:number|null=null;
  if(reference!==undefined){
    const target=inspectDensity(reference).matrix;
    if(target.length!==4)throw Error("Compare against a two-qubit state.");
    error=Math.hypot(...target.flatMap((row,i)=>row.map(([x,y],j)=>{
      const [u,v]=fit.state.matrix[i][j];
      return Math.hypot(x-u,y-v);
    })));
  }
  return {fit,witness,confidence,widths,radius,upper,supported,error};
}
