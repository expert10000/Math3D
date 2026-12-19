import {it} from "vitest";
import assert from "node:assert/strict";
import {densityFromState} from "../../../packages/core/src/quantumDensity";
import {pairMarginal,samplePair,reconstructPair,assessPair} from "../../../packages/core/src/pairTomography";

const near=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-11,x+" vs "+y);
const q=Math.SQRT1_2;
const bell=densityFromState([q,0,0,[0,-q]]).matrix;
it("keeps the requested bit order on nonadjacent pairs and traces the remaining qubits",()=>{
  const state=densityFromState([0,q,0,[0,q],0,0,0,0]).matrix;
  near(pairMarginal(state,0,2).probabilities[1],1);
  near(pairMarginal(state,2,0).probabilities[2],1);
  near(pairMarginal(state,1,2).matrix[1][3][1],-.5);
  near(pairMarginal(densityFromState([q,0,0,0,0,0,0,q]).matrix,0,2).purity,.5);
  for(const k of [0,-1,.1,2])assert.throws(()=>pairMarginal(bell,0,k));
  assert.throws(()=>pairMarginal(densityFromState([1,0,0,0,0,0]).matrix,0,1));
});
it("samples correlated joint outcomes in the phased Bell basis and replays seed zero",()=>{
  const s=samplePair(bell,0,1,256,0);
  assert.deepEqual(s.counts,samplePair(bell,0,1,256,0).counts);
  assert.notDeepEqual(s.counts,samplePair(bell,0,1,256,1).counts);
  for(const row of s.counts)assert.equal(row.reduce((x,y)=>x+y),256);
  for(const index of [1,3]){
    near(s.probabilities[index][1],.5);
    assert.equal(s.counts[index][0]+s.counts[index][3],0);
  }
  assert.equal(s.counts[8][1]+s.counts[8][2],0);
  for(const n of [0,-1,1.5,100001])assert.throws(()=>samplePair(bell,0,1,n,42));
  assert.throws(()=>samplePair(bell,0,1,1,2**32));
});
const bellCounts=samplePair(bell,0,1,100,10).probabilities.map(row=>row.map(p=>Math.round(p*100)));
const mixed=()=>Array.from({length:9},()=>[25,25,25,25]);
it("reconstructs the phased Bell matrix and a fully mixed state, including degenerate eigenspaces",()=>{
  const fit=reconstructPair(bellCounts);
  near(fit.state.matrix[0][3][1],.5);
  near(fit.state.purity,1);near(fit.correction,0);
  near(reconstructPair(mixed()).state.purity,.25);
});
it("weights unequal shot totals when estimating a shared single-qubit mean",()=>{
  const rows=mixed();
  rows[0]=[100,100,0,0];
  const fit=reconstructPair(rows);
  near(fit.raw[0],.5);near(fit.raw[3],0);
  assert.equal(fit.totals[0],400);
  assert.equal(fit.totals[3],400);
  near(fit.correction,0);
});
it("projects inconsistent positive XX, YY and ZZ parity onto the trace-one simplex",()=>{
  const rows=mixed();
  for(const k of [0,4,8])rows[k]=[50,0,0,50];
  const fit=reconstructPair(rows);
  near(fit.values[0],-.5);near(fit.correction,1/Math.sqrt(3));
  near(fit.state.trace,1);near(fit.state.spectrum[0],0);
  for(const v of fit.state.spectrum.slice(1))near(v,1/3);
  near(fit.fitted[6],1/3);
});
it("rejects missing settings, sparse rows and invalid counts before inversion",()=>{
  for(const row of [[0,0,0,0],[1,1,1],[1,.1,1,1],[-1,1,1,1],[NaN,1,1,1],[100000,1,0,0],new Array(4)]){
    const rows=mixed();rows[3]=row;
    assert.throws(()=>reconstructPair(rows),/YX/);
  }
  assert.throws(()=>reconstructPair(mixed().slice(1)));
  assert.throws(()=>reconstructPair(new Array(9)));
});
it("distinguishes a negative point estimate from evidence after allowing for sampling error",()=>{
  const small=assessPair(bellCounts,.95,bell);
  const big=assessPair(bellCounts.map(row=>row.map(n=>4*n)),.95,bell);
  near(small.witness.negativity,.5);
  near(small.radius,Math.sqrt(11*2*Math.log(600)/100)/2);
  near(small.radius,2*big.radius);near(big.error!,0);
  assert.equal(small.supported,false);assert.equal(big.supported,true);
  assert.ok(big.upper<0);
  assert.equal(assessPair(mixed()).supported,false);
  assert.equal(assessPair(mixed()).error,null);
  assert.ok(assessPair(bellCounts,.99).upper>small.upper);
  assert.throws(()=>assessPair(mixed(),.95,[[1,0],[0,0]]));
  for(const c of [0,.8,1,NaN])assert.throws(()=>assessPair(mixed(),c));
});
