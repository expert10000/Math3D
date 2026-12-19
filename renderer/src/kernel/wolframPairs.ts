import {applyQubitChannel,channelChoi,channelTransfer,chsh,densityFromState,noisyPair,optimalCHSH,
  pairEntanglement,pairMoments,reconstructPair,reconstructQubit,runBellCommand,
  type BellSettings,type QubitChannel} from "@math3d/core";

const q=Math.SQRT1_2;
const phased=densityFromState([q,0,0,[0,-q]]).matrix;
type Series=Record<string,number[]>;

export function channelFixture(){
  const grid=[0,1/4,1];
  const channels:QubitChannel[]=["dephasing","relaxation","depolarization"];
  const steps=channels.flatMap(channel=>grid.map(strength=>({channel,strength})));
  const probes=steps.map(step=>channelTransfer(step));
  const single=[[8,6,7],[10,10,10]].map(row=>reconstructQubit(row.map(plus=>({plus,minus:10-plus}))));
  // Uniform local marginals. First table represents the phased Bell state.
  // The second asks for three simultaneous positive parities, which is unphysical.
  const pairs=[[0,-1,0,-1,0,0,0,0,1],[1,0,0,0,1,0,0,0,1]]
    .map(row=>reconstructPair(row.map(v=>[1+v,1-v,1-v,1+v])));
  const series:Series={
    channel:steps.flatMap(s=>applyQubitChannel(phased,s.channel,s.strength,1).output.matrix.flat(2)),
    choi:steps.flatMap(s=>channelChoi(s).state.matrix.flat(2)),
    transfer:probes.flatMap(p=>[...p.matrix.flat(),...p.offset]),
    single:single.flatMap(x=>x.state.matrix.flat(2)),
    inversion:pairs.flatMap(x=>x.linear.flat(2)),
    fitted:pairs.flatMap(x=>x.state.matrix.flat(2))
  };
  return {fixture:"local-channels/Pauli-fits",grid,series};
}

export function bellFixture(){
  const grid=[0,1-q,.5,2/3,1];
  const states=grid.map(p=>noisyPair(phased,p));
  states.push(densityFromState([0,q,-q,0]).matrix,densityFromState([.6,0,0,[0,.8]]).matrix,
    densityFromState([0,1,0,0]).matrix);
  const settings:BellSettings=[[1,0,0],[0,0,1],[0,-q,q],[0,-q,-q]];
  const scores=states.map(r=>chsh(r,settings)),metrics=states.map(r=>pairEntanglement(r));
  const series:Series={
    tensor:states.flatMap(r=>pairMoments(r).tensor.flat()),
    joint:scores.flatMap(s=>s.terms.flatMap(t=>t.probabilities)),
    signed:scores.map(s=>s.value),
    maximum:metrics.map(m=>m.maximum),
    attained:states.map(r=>optimalCHSH(r).achieved),
    concurrence:metrics.map(m=>m.concurrence),
    negativity:metrics.map(m=>m.negativity),
    limits:metrics.flatMap(m=>[m.chshLimit,m.entanglementLimit]),
    command:states.map(r=>Number(runBellCommand("2*Sqrt[Total[Eigenvalues[Transpose[t] . t, 2]]]",r,settings)))
  };
  return {fixture:"CHSH/spin-flip",grid,series};
}
