import {densityFromState,inspectDensity} from "./quantumDensity";
import {conj,hermitian,mul,one,pauli,sum,zero,type Matrix} from "./qubitTools";
import type {SpectralScalar as Z} from "./spectralDynamics";

const q=Math.SQRT1_2;
const single:Record<string,Matrix>={
  ...pauli,H:[[[q,0],[q,0]],[[q,0],[-q,0]]],S:[[one,zero],[zero,[0,1]]],
};
export type QubitGate={gate:"X"|"Y"|"Z"|"H"|"S";target:number}|{gate:"CNOT";target:number;control:number};
const range=(n:number)=>Array.from({length:n},(_,i)=>i);
const product=(a:Matrix,b:Matrix)=>a.map(row=>b.map((_,j)=>sum(b.length,k=>mul(row[k],b[k][j]))));

/** Big-endian wires. Every returned entry belongs to the caller. */
export function qubitGateMatrix(bits:number,step:QubitGate):Matrix{
  if(!Number.isInteger(bits)||bits<1||bits>4)throw Error("Use one to four qubits.");
  const mask=(wire:number)=>{
    if(!Number.isInteger(wire)||wire<0||wire>=bits)throw Error("Wire outside the register.");
    return 1<<(bits-1-wire);
  };
  const t=mask(step.target),indices=range(1<<bits);
  if(step.gate==="CNOT"){
    const c=mask(step.control);
    if(c===t)throw Error("CNOT requires distinct wires.");
    return indices.map(i=>indices.map((j):Z=>[Number(i===(j&c?j^t:j)),0]));
  }
  if(!Object.hasOwn(single,step.gate))throw Error("Unknown gate.");
  const gate=single[step.gate];
  return indices.map(i=>indices.map((j):Z=>(i&~t)===(j&~t)?
    [...gate[Number(!!(i&t))][Number(!!(j&t))]]:[0,0]));
}

/** Include the input as snapshot zero. Each step computes U ρ U†. */
export function runQubitCircuit(raw:unknown,steps:readonly QubitGate[]){
  if(!Array.isArray(steps)||steps.length>32)throw Error("Use at most 32 gates.");
  const start=inspectDensity(raw),bits=Math.log2(start.matrix.length);
  if(!Number.isInteger(bits)||bits<1)throw Error("Expected a qubit register.");
  const states=[start];
  for(const step of steps){
    const u=qubitGateMatrix(bits,step),left=product(u,states[states.length-1].matrix);
    states.push(inspectDensity(hermitian(u.length,(i,j)=>sum(u.length,k=>mul(left[i][k],conj(u[j][k]))))));
  }
  return states;
}

function qubit(raw:unknown){
  const state=inspectDensity(raw);
  if(state.matrix.length!==2)throw Error("Expected a single-qubit density matrix.");
  return state;
}
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
/** Squared Uhlmann fidelity for two qubits considered separately. */
export function qubitFidelity(first:unknown,second:unknown){
  const a=qubit(first),b=qubit(second);
  const det=(s:typeof a)=>s.spectrum[0]<=8*Number.EPSILON?0:s.spectrum[0]*s.spectrum[1];
  const ab=product(a.matrix,b.matrix);
  return clamp(ab[0][0][0]+ab[1][1][0]+2*Math.sqrt(det(a)*det(b)));
}

export function phiPlusResource(noise=0){
  return densityFromState([q,0,0,q],noise).matrix;
}

/** Fixed Φ+ protocol, averaged over uniformly distributed pure input states.
 * No optimization over local changes of basis. */
export function teleportationBenchmark(raw:unknown){
  const {matrix:r}=inspectDensity(raw);
  if(r.length!==4)throw Error("Expected a two-qubit resource.");
  const overlap=clamp((r[0][0][0]+r[3][3][0]+2*r[0][3][0])/2);
  const average=(1+2*overlap)/3;
  return {overlap,average,beatsClassical:average>2/3+1e-12,
    noiseLimit:overlap>.5+1e-12?(overlap-.5)/(overlap-.25):0};
}

export const teleportationSteps=[
  {gate:"CNOT",control:0,target:1},{gate:"H",target:0}
] as const;

/** Wires in order: message, Alice, Bob. Measure the first two in the
 * computational basis. Keep subnormalized blocks for unconditional means. */
export function teleportQubit(message:unknown,resource:unknown){
  const input=qubit(message).matrix,benchmark=teleportationBenchmark(resource);
  const pair=inspectDensity(resource).matrix;
  const joint=hermitian(8,(i,j)=>mul(input[i>>2][j>>2],pair[i&3][j&3]));
  const snapshots=runQubitCircuit(joint,teleportationSteps);
  const measured=snapshots[2].matrix;
  const branches=range(4).map(k=>{
    const bits=k.toString(2).padStart(2,"0"),flip=k&1,phase=k>>1;
    const block=hermitian(2,(i,j)=>measured[2*k+i][2*k+j]);
    const probability=clamp(block[0][0][0]+block[1][1][0]);
    const correctedBlock=hermitian(2,(i,j)=>mul([phase&&i!==j?-1:1,0],block[i^flip][j^flip]));
    const normalize=(m:Matrix)=>hermitian(2,(i,j)=>mul([1/probability,0],m[i][j]));
    const raw=probability>1e-12?normalize(block):null;
    const corrected=probability>1e-12?normalize(correctedBlock):null;
    return {bits,probability,correction:["I","X","Z","X then Z"][k],block,correctedBlock,raw,corrected,
      fidelity:corrected?qubitFidelity(input,corrected):null};
  });
  const merge=(key:"block"|"correctedBlock")=>inspectDensity(
    hermitian(2,(i,j)=>sum(4,k=>branches[k][key][i][j]))).matrix;
  const received=merge("block"),output=merge("correctedBlock");
  return {input,snapshots,branches,received,output,benchmark,
    uncorrectedFidelity:qubitFidelity(input,received),fidelity:qubitFidelity(input,output)};
}
