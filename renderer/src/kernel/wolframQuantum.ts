import {canonicalJsonStringify as json,requireBoundedMathData,readTwoState,pauliXStudy,
  checkTwoStateEvolution,type TwoState,type TwoStateInput} from "@math3d/core";
import {referenceRow} from "./wolframEvolution";

export function compareQuantum(raw:unknown,expected:TwoStateInput=pauliXStudy()){
  requireBoundedMathData(raw);
  const wire=raw as {version:number;digits:number;input:TwoStateInput;energies:number[];states:TwoState[];probabilities:number[]};
  const source=readTwoState(expected),input=readTwoState(wire.input);
  const sameTimes=input.times.length===source.times.length&&input.times.every((t,i)=>Math.abs(t-source.times[i])<=1e-13);
  if(wire.version!==1||wire.digits!==15||!sameTimes||json({...input,times:source.times})!==json(source)||
    !Array.isArray(wire.energies)||wire.energies.length!==2||
    !Array.isArray(wire.states)||wire.states.length!==source.times.length||
    !Array.isArray(wire.probabilities)||wire.probabilities.length!==source.times.length)
    throw Error("Quantum basis, Hamiltonian, sampling grid or precision differs.");
  const native=checkTwoStateEvolution(source);
  const rows=native.energies.map((e,i)=>referenceRow("Energy "+i,e,wire.energies[i],1e-11));
  native.samples.forEach((s,i)=>{
    const state=wire.states[i];
    if(!Array.isArray(state)||state.length!==2||!state.every(a=>Array.isArray(a)&&a.length===2&&a.every(Number.isFinite)))
      throw Error("Malformed complex state.");
    const amplitudes=state.flat();
    s.state.flat().forEach((value,k)=>rows.push(referenceRow(
      ["Re ψ₀","Im ψ₀","Re ψ₁","Im ψ₁"][k]+" at sample "+i,value,amplitudes[k],1e-11)));
    const probability=wire.probabilities[i];
    const row=referenceRow("P(1) at sample "+i,s.p1,probability,1e-11);
    rows.push(row);
  });
  return {wire,rows,passes:native.check.passes&&rows.every(r=>r.passes),rk4Error:native.check.maxError};
}
