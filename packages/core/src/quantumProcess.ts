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
