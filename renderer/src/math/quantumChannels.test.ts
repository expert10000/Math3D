import {it} from "vitest";
import assert from "node:assert/strict";
import {densityFromState,reduceDensity} from "../../../packages/core/src/quantumDensity";
import {applyQubitChannel} from "../../../packages/core/src/quantumChannels";

const near=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-11,x+" vs "+y);
const q=Math.SQRT1_2;
const bell=densityFromState([q,0,0,[0,-q]]).matrix;
it("acts on exactly the chosen qubit and preserves trace and the other marginal",()=>{
  for(const channel of ["relaxation","dephasing","depolarization"] as const){
    const {output,completeness}=applyQubitChannel(bell,channel,.4,0);
    near(output.trace,1);near(completeness,0);
    near(reduceDensity(output.matrix,2).b.purity,.5);
  }
  near(applyQubitChannel(bell,"relaxation",1,1).output.probabilities[2],.5);
  near(applyQubitChannel(bell,"relaxation",1,0).output.probabilities[1],.5);
  near(applyQubitChannel(bell,"dephasing",.3).output.matrix[0][3][1],.35);
  near(applyQubitChannel(bell,"depolarization",1).output.purity,.25);
});
it("rejects fractional and invalid targets, dimensions and probabilities",()=>{
  for(const i of [2,-1,.2])assert.throws(()=>applyQubitChannel(bell,"dephasing",1,i));
  for(const p of [-.01,1.1,NaN])assert.throws(()=>applyQubitChannel(bell,"relaxation",p));
  assert.throws(()=>applyQubitChannel(densityFromState([1,0,0]).matrix,"relaxation",1));
});
