import {it} from "vitest";
import assert from "node:assert/strict";
import {pauliXStudy,readTwoState,twoStateSpectrum} from "../../../packages/core/src/twoStateQuantum";
it("validates Hermiticity, normalization, units, basis and time budget",()=>{
  const x=pauliXStudy();
  assert.deepEqual(twoStateSpectrum(x).energies,[-1,1]);
  for(const patch of [{matrix:[[[0,0],[0,1]],[[0,1],[0,0]]]},{initial:[[1,0],[0,1]]},{basis:["1","0"]},
    {units:"J"},{hbar:2},{times:[0,1,1]},{times:[0,33]},{times:[0,NaN]},{extra:1}]){
    assert.throws(()=>readTwoState({...x,...patch}));
  }
  x.matrix=[[[2,0],[0,-3]],[[0,3],[2,0]]];
  assert.deepEqual(twoStateSpectrum(x).energies,[-1,5]);
});

import {propagateTwoState} from "../../../packages/core/src/twoStateQuantum";
it("reproduces Pauli X transition probabilities, amplitudes and Bloch orientation",()=>{
  const r=propagateTwoState(pauliXStudy());
  for(const s of r.samples){
    assert.ok(Math.abs(s.p1-Math.sin(s.time)**2)<1e-14);
    assert.ok(Math.abs(s.state[1][1]+Math.sin(s.time))<1e-14);
    assert.ok(Math.abs(s.bloch[1]+Math.sin(2*s.time))<1e-14);
  }
  assert.ok(r.normDrift<1e-14&&r.energyDrift<1e-14);
});
it("handles Pauli Y and a degenerate spectrum with a nonzero global phase",()=>{
  const input=pauliXStudy();
  input.matrix=[[[0,0],[0,-1]],[[0,1],[0,0]]];
  assert.ok(Math.abs(propagateTwoState(input).samples[4].state[1][0]-1)<1e-13);
  input.matrix=[[[1,0],[0,0]],[[0,0],[1,0]]];
  const r=propagateTwoState(input);
  assert.equal(r.gap,0);
  assert.equal(r.samples[4].state[0][1],-1);
  assert.equal(r.samples[4].p1,0);
});

import {checkTwoStateEvolution} from "../../../packages/core/src/twoStateQuantum";
it("independently checks complex coupling with a nonuniform time grid",()=>{
  const x=pauliXStudy();
  x.matrix=[[[1,0],[.5,-.4]],[[.5,.4],[-2,0]]];
  x.initial=[[.5,.5],[.5,-.5]];
  x.times=[0,.03,1.9,10,32];
  const r=checkTwoStateEvolution(x);
  assert.ok(r.check.passes&&r.check.steps>1000);
  assert.ok(r.energyDrift<1e-12&&r.normDrift<1e-12);
  x.matrix=[[[0,0],[0,0]],[[0,0],[0,0]]];
  assert.equal(checkTwoStateEvolution(x).check.maxError,0);
});
