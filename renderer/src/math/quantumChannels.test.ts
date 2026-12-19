import {it} from "vitest";
import assert from "node:assert/strict";
import {densityFromState,reduceDensity} from "../../../packages/core/src/quantumDensity";
import {applyQubitChannel,measureQubit,distinguishDensity} from "../../../packages/core/src/quantumChannels";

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
it("resolves Y phase, refuses to condition on zero, and retains the nonselective mixture",()=>{
  const y=measureQubit(densityFromState([q,[0,q]]).matrix,"Y");
  near(y.expectation,1);assert.equal(y.outcomes[1].state,null);
  const z=measureQubit(bell,"Z",1);
  near(z.unobserved.purity,.5);near(z.outcomes[0].probability,.5);
  near(z.outcomes[1].state!.probabilities[3],1);
  const x=measureQubit(bell,"X",0);
  near(x.outcomes[0].state!.matrix[0][1][1],.25);
  near(x.outcomes[1].state!.matrix[0][1][1],-.25);
});
it("checks the optimal equal-prior decision for identical, orthogonal and nonorthogonal states",()=>{
  const zero=densityFromState([1,0]).matrix,one=densityFromState([0,1]).matrix;
  near(distinguishDensity(bell,bell).success,.5);
  near(distinguishDensity(zero,one).success,1);
  const y=densityFromState([q,[0,q]]).matrix;
  near(distinguishDensity(zero,y).distance,q);
  near(distinguishDensity(y,zero).success,(1+q)/2);
  near(distinguishDensity(bell,applyQubitChannel(bell,"depolarization",1).output.matrix).distance,.75);
  assert.throws(()=>distinguishDensity(bell,one));
});
