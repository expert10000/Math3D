import {it} from "vitest";
import assert from "node:assert/strict";
import {densityFromState} from "../../../packages/core/src/quantumDensity";
import {measureQubit} from "../../../packages/core/src/quantumChannels";
import {qubitMarginal,sampleQubit,tomographyAxes,reconstructQubit,assessTomography} from "../../../packages/core/src/qubitTomography";

const near=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-11,x+" vs "+y);
const q=Math.SQRT1_2;
const bell=densityFromState([q,0,0,q]).matrix;
const phased=densityFromState([0,q,0,[0,q],0,0,0,0]).matrix;
it("extracts a non-adjacent qubit with the Y sign and bit order used by projective measurements",()=>{
  for(const [target,expected] of [[0,[0,0,1]],[1,[0,1,0]],[2,[0,0,-1]]] as const){
    const {vector}=qubitMarginal(phased,target);
    tomographyAxes.forEach((axis,i)=>{
      near(vector[i],expected[i]);
      near(vector[i],measureQubit(phased,axis,target).expectation);
    });
  }
  near(qubitMarginal(bell,0).state.purity,.5);
});
it("repeats seeded experiments exactly, keeps eigenstates deterministic and validates the budget",()=>{
  const a=sampleQubit(phased,1,128,0);
  assert.deepEqual(a,sampleQubit(phased,1,128,0));
  assert.notDeepEqual(a.counts,sampleQubit(phased,1,128,42).counts);
  assert.deepEqual(a.counts[1],{plus:128,minus:0});
  assert.equal(sampleQubit(phased,2,128,42).counts[2].plus,0);
  for(const n of [0,.5,-2,NaN,100001])assert.throws(()=>sampleQubit(bell,0,n,0));
  for(const seed of [-1,1.2,Infinity,2**32])assert.throws(()=>sampleQubit(bell,0,1,seed));
  for(const k of [-1,.5,2])assert.throws(()=>qubitMarginal(bell,k));
  assert.throws(()=>qubitMarginal(densityFromState([1,0,0]).matrix,0));
});
const balanced={plus:50,minus:50},positive={plus:100,minus:0};
it("inverts unequal X, Y, Z counts and preserves imaginary off-diagonal entries",()=>{
  const fit=reconstructQubit([balanced,{plus:3,minus:1},{plus:0,minus:2}]);
  near(fit.raw[1],.5);near(fit.raw[2],-1);
  const y=reconstructQubit([balanced,positive,balanced]);
  near(y.state.matrix[0][1][1],-.5);near(y.state.purity,1);near(y.correction,0);
  near(reconstructQubit([balanced,balanced,balanced]).state.purity,.5);
});
it("exposes the unphysical vector before projecting to the closest point on the unit ball",()=>{
  const fit=reconstructQubit([positive,positive,positive]);
  near(fit.length,Math.sqrt(3));near(fit.correction,Math.sqrt(3)-1);
  fit.vector.forEach(x=>near(x,1/Math.sqrt(3)));
  near(fit.state.trace,1);near(fit.state.spectrum[0],0);
});
it("refuses incomplete, sparse, negative, fractional or empty measurement rows",()=>{
  for(const rows of [[],[balanced],new Array(3),[positive,positive,positive,positive]])
    assert.throws(()=>reconstructQubit(rows));
  for(const plus of [-1,0,1.1,100001,NaN])assert.throws(()=>reconstructQubit([balanced,positive,{plus,minus:0}]));
});
it("bounds all three means together, clips endpoints and tightens with the square root of the budget",()=>{
  const counts=[balanced,balanced,positive];
  const small=assessTomography(counts);
  const large=assessTomography(counts.map(c=>({plus:c.plus*4,minus:c.minus*4})));
  near(small.bound,2*large.bound);
  near(small.intervals[2].high,1);
  near(small.intervals[2].low,1-Math.sqrt(2*Math.log(120)/100));
  assert.ok(assessTomography(counts,.99).bound>small.bound);
  assert.equal(small.comparison,null);
  for(const c of [.8,1,NaN])assert.throws(()=>assessTomography(counts,c));
});
it("compares mixed, pure and orthogonal qubits by trace distance and squared fidelity",()=>{
  const counts=[balanced,balanced,positive];
  const same=assessTomography(counts,.95,[[1,0],[0,0]]).comparison!;
  near(same.fidelity,1);near(same.distance,0);
  const other=assessTomography(counts,.95,[[0,0],[0,1]]).comparison!;
  near(other.fidelity,0);near(other.distance,1);
  const mixed=assessTomography(counts,.95,[[.5,0],[0,.5]]).comparison!;
  near(mixed.fidelity,.5);near(mixed.distance,.5);
  assert.throws(()=>assessTomography(counts,.95,bell));
});
it("uses the pure-state overlap after projection even when the normalized length rounds down",()=>{
  const counts=[positive,positive,balanced];
  const result=assessTomography(counts,.95,[[.5,0],[0,.5]]);
  near(result.comparison!.fidelity,.5);
  const partlyMixed=assessTomography(counts,.95,[[.5,.25],[.25,.5]]);
  near(partlyMixed.comparison!.fidelity,(1+.5*Math.SQRT1_2)/2);
});
