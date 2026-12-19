import {it} from "vitest";
import assert from "node:assert/strict";
import {pauliXStudy} from "@math3d/core";
import {compareQuantum} from "./wolframQuantum";
it("checks the Pauli spectrum and catches phase, population, basis and time mismatches",()=>{
  const input=pauliXStudy();
  const wire={version:1,digits:15,input,energies:[-1,1],
    states:input.times.map(t=>[[Math.cos(t),0],[0,-Math.sin(t)]]),probabilities:input.times.map(t=>Math.sin(t)**2)};
  assert.ok(compareQuantum(wire).passes);
  assert.throws(()=>compareQuantum({...wire,input:{...input,basis:["1","0"]}}));
  assert.throws(()=>compareQuantum({...wire,input:{...input,times:[0,1]}}));
  assert.ok(!compareQuantum({...wire,energies:[1,-1]}).passes);
  assert.ok(!compareQuantum({...wire,probabilities:input.times.map(()=>0)}).passes);
  wire.states[4][1][1]*=-1;
  assert.ok(!compareQuantum(wire).passes);
});
