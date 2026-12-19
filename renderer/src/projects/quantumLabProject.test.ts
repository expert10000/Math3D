import {it} from "vitest";
import assert from "node:assert/strict";
import {checkTwoStateEvolution} from "@math3d/core";
import {quantumInput,exportQuantumLab,replayQuantumLab} from "./quantumLabProject";

it("replays the selected state, controls and full amplitudes with independently checked evidence",()=>{
  const result=checkTwoStateEvolution(quantumInput(["1","-2","0.5"],"+"));
  const restored=replayQuantumLab(exportQuantumLab(result,51));
  assert.equal(restored.index,51);assert.equal(restored.basis,"+");
  assert.deepEqual(restored.controls,["1","-2","0.5"]);
  assert.deepEqual(restored.result.samples,result.samples);
  assert.throws(()=>exportQuantumLab(result,257));
  result.samples[1].state[0][0]+=.01;
  assert.throws(()=>replayQuantumLab(exportQuantumLab(result,51)),/mismatch/);
});
