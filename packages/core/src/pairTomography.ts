import {inspectDensity} from "./quantumDensity";
import {tomographyAxes} from "./qubitTomography";
import {type Matrix,hermitian,identity,mul,pauli,shotStream,sum} from "./qubitTools";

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
