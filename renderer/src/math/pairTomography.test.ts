import {it} from "vitest";
import assert from "node:assert/strict";
import {densityFromState} from "../../../packages/core/src/quantumDensity";
import {pairMarginal,samplePair} from "../../../packages/core/src/pairTomography";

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
