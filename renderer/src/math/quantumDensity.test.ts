import {it} from "vitest";
import assert from "node:assert/strict";
import {densityFromState,inspectDensity,reduceDensity,densityEntanglement} from "../../../packages/core/src/quantumDensity";

const near=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-11,x+" vs "+y);
const half=Math.SQRT1_2;
const bell=[half,0,0,[0,-half]];
it("keeps the sign of complex coherence and distinguishes mixing from superposition",()=>{
  const pure=densityFromState(bell);
  near(pure.matrix[0][3][1],.5);
  near(pure.matrix[3][0][1],-.5);
  near(pure.purity,1);near(pure.entropy,0);near(pure.trace,1);
  const mixed=densityFromState(bell,1);
  near(mixed.purity,.25);near(mixed.entropy,2);
  mixed.probabilities.forEach(p=>near(p,.25));
});
it("rejects unphysical states, malformed amplitudes and invalid noise",()=>{
  for(const a of [[[1,0],[0,1]],[[1.1,0],[0,-.1]],[[1,1],[0,0]]])assert.throws(()=>inspectDensity(a));
  for(const x of [[0],[1,1],[[1,"0"]],[Infinity],[],Array(17).fill(0)])assert.throws(()=>densityFromState(x));
  for(const noise of [-.01,NaN,1.1])assert.throws(()=>densityFromState([1],noise));
});

it("traces either factor of a complex 2 × 3 product state in the declared order",()=>{
  const {a,b,mutualInformation}=reduceDensity(densityFromState([0,half,0,0,[0,half],0]).matrix,2);
  near(a.matrix[0][1][1],-.5);near(a.purity,1);near(b.probabilities[1],1);
  near(mutualInformation,0);
  for(const d of [0,1,1.5,4,6,NaN])assert.throws(()=>reduceDensity(densityFromState([1,0,0,0,0,0]).matrix,d));
});
it("distinguishes joint and subsystem entropy for a pure entangled state",()=>{
  const r=reduceDensity(densityFromState(bell).matrix,2);
  near(r.a.entropy,1);near(r.b.entropy,1);near(r.joint.entropy,0);near(r.mutualInformation,2);
});

it("resolves the Bell mixture threshold and reports the partial-transpose witness",()=>{
  for(const noise of [0,.5,2/3-1e-6,2/3,2/3+1e-6,1]){
    const r=densityEntanglement(densityFromState(bell,noise).matrix,2);
    near(r.values[0],(3*noise-2)/4);near(r.negativity,Math.max(0,(2-3*noise)/4));
    assert.equal(r.negative,noise<2/3);
    if(!noise)near(r.logNegativity,1);
  }
  const correlated=inspectDensity([[.5,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,.5]]);
  near(reduceDensity(correlated.matrix,2).mutualInformation,1);
  near(densityEntanglement(correlated.matrix,2).negativity,0);
});
it("does not claim separability for positive partial transpose in higher dimensions",()=>{
  const rho=densityFromState([1,...Array(8).fill(0)],1).matrix;
  assert.equal(densityEntanglement(rho,3).verdict,"Inconclusive");
  assert.throws(()=>densityEntanglement(rho,2));
});
