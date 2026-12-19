import {it} from "vitest";
import assert from "node:assert/strict";
import {densityFromState} from "../../../packages/core/src/quantumDensity";
import {measureQubit} from "../../../packages/core/src/quantumChannels";
import {qubitMarginal,sampleQubit,tomographyAxes} from "../../../packages/core/src/qubitTomography";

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
