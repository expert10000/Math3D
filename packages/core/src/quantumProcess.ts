import {applyQubitChannel,type QubitChannel} from "./quantumChannels";
import {densityFromState,reduceDensity} from "./quantumDensity";
import type {SpectralScalar} from "./spectralDynamics";

export type ChannelStep={channel:QubitChannel;strength:number};
const q=Math.SQRT1_2;
function steps(matrix:SpectralScalar[][],first:ChannelStep,second?:ChannelStep){
  const one=applyQubitChannel(matrix,first.channel,first.strength,0).output;
  return second?applyQubitChannel(one.matrix,second.channel,second.strength,0).output:one;
}

/** Normalized Choi state with output first, untouched reference second. */
export function channelChoi(first:ChannelStep,second?:ChannelStep){
  const bell=densityFromState([q,0,0,q]);
  const state=steps(bell.matrix,first,second);
  const {a,b}=reduceDensity(state.matrix,2);
  const deviation=(x:typeof a)=>Math.max(Math.abs(x.probabilities[0]-.5),Math.hypot(...x.matrix[0][1]));
  const traceError=deviation(b);
  if(traceError>1e-11)throw Error("Channel changed the reference marginal.");
  return {state,traceError,unitalError:deviation(a),rank:state.spectrum.filter(v=>v>1e-12).length};
}

const probes:(number|SpectralScalar)[][]=[
  [q,q],[q,-q],[q,[0,q]],[q,[0,-q]],[1,0],[0,1],
];
const axes=[0,1,2];
/** Recover r' = M r + t from the signed Pauli eigenstates. */
export function channelTransfer(first:ChannelStep,second?:ChannelStep){
  const samples=probes.map(input=>{
    const {matrix:m}=steps(densityFromState(input).matrix,first,second);
    return [2*m[0][1][0],-2*m[0][1][1],m[0][0][0]-m[1][1][0]];
  });
  const matrix=axes.map(i=>axes.map(j=>(samples[2*j][i]-samples[2*j+1][i])/2));
  const offset=axes.map(i=>samples.reduce((s,v)=>s+v[i],0)/6);
  const error=Math.max(...samples.flatMap((v,k)=>axes.map(i=>
    Math.abs(offset[i]+(k%2?-1:1)*matrix[i][k>>1]-v[i]))));
  if(error>1e-11)throw Error("Inconsistent Pauli probe results.");
  return {matrix,offset,samples,error};
}

/** One-qubit fidelity relative to the identity operation, with a six-state cross-check. */
export function inspectQubitProcess(first:ChannelStep,second?:ChannelStep){
  const choi=channelChoi(first,second),transfer=channelTransfer(first,second);
  const c=choi.state.matrix;
  const overlap=(c[0][0][0]+c[3][3][0]+2*c[0][3][0])/2;
  const average=(2*overlap+1)/3;
  const probesMean=transfer.samples.reduce((s,v,k)=>s+(1+(k%2?-1:1)*v[k>>1])/2,0)/6;
  const error=Math.abs(average-probesMean);
  if(error>1e-11||overlap< -1e-11||overlap>1+1e-11)throw Error("Process fidelity check failed.");
  const reverse=second?channelTransfer(second,first):undefined;
  const orderDifference=reverse?Math.max(...transfer.samples.map((v,k)=>
    Math.hypot(...v.map((x,i)=>x-reverse.samples[k][i]))/2)):null;
  return {choi,transfer,overlap:Math.max(0,Math.min(1,overlap)),average:Math.min(1,average),
    probesMean,error,orderDifference};
}
