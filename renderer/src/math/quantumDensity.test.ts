import {it} from "vitest";
import assert from "node:assert/strict";
import {densityFromState,inspectDensity} from "../../../packages/core/src/quantumDensity";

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
