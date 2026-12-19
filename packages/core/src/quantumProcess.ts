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

const probes:SpectralScalar[][]=[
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
