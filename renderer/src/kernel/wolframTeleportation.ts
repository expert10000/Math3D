import {densityFromState,nativeMatrixExamples,phiPlusResource,qubitFidelity,runNativeCommand,
  runQubitCircuit,teleportQubit,type SpectralScalar} from "@math3d/core";

const state=(amplitudes:unknown)=>densityFromState(amplitudes).matrix;
const q=Math.SQRT1_2;
type Series=Record<string,number[]>;

export function gatesFixture(){
  const stages=runQubitCircuit(state([1,0,0,0]),[
    {gate:"H",target:0},{gate:"CNOT",control:0,target:1},{gate:"S",target:1}
  ]);
  const up=state([1,0]),down=state([0,1]),y=state([q,[0,q]]),mixed=[[.5,0],[0,.5]];
  const fidelity=[qubitFidelity(up,down),qubitFidelity(y,mixed),qubitFidelity(y,y),
    qubitFidelity([[.9,0],[0,.1]],[[.1,0],[0,.9]]),qubitFidelity(mixed,mixed)];
  const commands=nativeMatrixExamples.flatMap(source=>{
    const value=runNativeCommand(source);
    if(typeof value==="number")return [value];
    if(!Array.isArray(value))throw Error("A real command result is required.");
    return value.flat().map(n=>{
      if(typeof n!=="number"||!Number.isFinite(n))throw Error("Expected finite real entries.");
      return n;
    });
  });
  const series:Series={stages:stages.flatMap(s=>s.matrix.flat(2)),fidelity,commands};
  return {fixture:"H-CNOT-S/commands",grid:[0,1,2,3],series};
}

export function teleportationFixture(){
  const grid=[0,1/3,2/3,1];
  const resources=grid.map(p=>phiPlusResource(p));
  resources.push(state([q,0,0,[0,-q]]),state([1,0,0,0]),state([.6,0,0,.8]));
  const inputs=[state([.6,[0,.8]]),state([1,0]),state([q,q])];
  const runs=resources.flatMap(r=>inputs.map(input=>teleportQubit(input,r)));
  const pack=(m:SpectralScalar[][])=>m.flat(2);
  // Retain zero-probability branches as zero blocks. No division at the boundary.
  const series:Series={
    outcomes:runs.flatMap(r=>r.branches.map(b=>b.probability)),
    blocks:runs.flatMap(r=>r.branches.flatMap(b=>pack(b.block))),
    received:runs.flatMap(r=>pack(r.received)),output:runs.flatMap(r=>pack(r.output)),
    fidelity:runs.map(r=>r.fidelity),
    mean:resources.map((_,i)=>runs[i*inputs.length].benchmark.average),
    command:resources.map(resource=>Number(runNativeCommand(
      "M3DQubitFidelity[message,M3DTeleport[message,resource]]",{message:inputs[0],resource})))
  };
  return {fixture:"teleport/conditional",grid,series};
}
