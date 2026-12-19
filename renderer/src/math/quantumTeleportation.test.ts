import {it} from "vitest";
import assert from "node:assert/strict";
import {densityFromState} from "../../../packages/core/src/quantumDensity";
import {phiPlusResource,qubitGateMatrix,runQubitCircuit,qubitFidelity,teleportQubit,teleportationBenchmark} from "../../../packages/core/src/quantumTeleportation";

const state=(a:unknown)=>densityFromState(a).matrix;
const near=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-11,x+" vs "+y);
const q=Math.SQRT1_2,plusY=state([q,[0,q]]),up=state([1,0]),down=state([0,1]),mixed=[[.5,0],[0,.5]];
it("constructs Bell and phased states on big-endian wires without mutating earlier snapshots",()=>{
  const steps=runQubitCircuit(state([1,0,0,0]),[
    {gate:"H",target:0},{gate:"CNOT",control:0,target:1},{gate:"S",target:1}]);
  near(steps[0].probabilities[0],1);near(steps[1].probabilities[2],.5);
  near(steps[2].matrix[0][3][0],.5);near(steps[3].matrix[0][3][1],-.5);
  near(qubitGateMatrix(3,{gate:"CNOT",control:2,target:0})[5][1][0],1);
  assert.throws(()=>qubitGateMatrix(2,{gate:"CNOT",control:0,target:0}));
  assert.throws(()=>runQubitCircuit(up,[{gate:"H",target:1}]));
  assert.throws(()=>runQubitCircuit(up,Array(33).fill({gate:"X",target:0})));
});
it("uses squared mixed-state fidelity and rejects non-qubit or invalid inputs",()=>{
  near(qubitFidelity(up,down),0);near(qubitFidelity(mixed,plusY),.5);
  near(qubitFidelity(mixed,mixed),1);
  near(qubitFidelity([[.9,0],[0,.1]],[[.1,0],[0,.9]]),.36);
  assert.throws(()=>qubitFidelity(phiPlusResource(),mixed));
  assert.throws(()=>qubitFidelity([[2,0],[0,-1]],up));
});
it("corrects every ideal outcome for complex and mixed inputs and preserves Bob's marginal before corrections",()=>{
  for(const input of [up,down,plusY,state([.6,[0,-.8]]),mixed]){
    const result=teleportQubit(input,phiPlusResource());
    near(result.fidelity,1);near(result.received[0][0][0],.5);near(result.received[0][1][1],0);
    for(const b of result.branches){near(b.probability,.25);near(b.fidelity!,1);}
  }
});
it("separates single-input fidelity from the six-state average and handles impossible branches",()=>{
  const product=teleportQubit(up,state([1,0,0,0]));
  near(product.fidelity,1);near(product.benchmark.average,2/3);
  assert.equal(product.branches[1].corrected,null);
  assert.equal(product.branches[1].fidelity,null);
  for(const p of [0,.25,1/3,.5,2/3,1]){
    const r=phiPlusResource(p),b=teleportationBenchmark(r);
    near(b.average,1-p/2);
    assert.equal(b.beatsClassical,p<2/3);
    near(teleportQubit(plusY,r).fidelity,1-p/2);
  }
  near(teleportationBenchmark(phiPlusResource()).noiseLimit,2/3);
  const arbitrary=densityFromState([.5,[0,.5],-.5,.5],.13).matrix;
  const inputs=[up,down,plusY,state([q,[0,-q]]),state([q,q]),state([q,-q])];
  near(inputs.reduce((s,v)=>s+teleportQubit(v,arbitrary).fidelity,0)/6,teleportationBenchmark(arbitrary).average);
  assert.throws(()=>teleportQubit(mixed,up));
});
