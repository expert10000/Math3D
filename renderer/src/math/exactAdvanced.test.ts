import { it } from "vitest";
import assert from "node:assert/strict";
import { numericSvd, multiplyNumericMatrices, transposeNumericMatrix } from "@math3d/core";

it("compares the repeated right singular space by its projector and reports scaled diagnostics",()=>{
  for (const scale of [1e-180,1,1e180]) {
    const d = numericSvd([[0,scale,0],[-scale,0,0]]).decomposition!;
    assert.equal(d.numericalRank,2);
    assert.ok(d.reconstructionResidual<1e-12 && d.orthogonalityResidual<1e-12);
    const projector=multiplyNumericMatrices(transposeNumericMatrix(d.right),d.right);
    assert.ok(projector.every((row,i)=>row.every((v,j)=>Math.abs(v-Number(i===j&&i<2))<1e-12)));
    assert.ok(Math.abs(d.conditionEstimate!-1)<1e-12);
  }
});
it("separates numerical rank from exact rank and bounds the dilation",()=>{
  const a=[[1,0],[0,1e-8]];
  assert.equal(numericSvd(a,{rankTolerance:1e-7}).decomposition!.numericalRank,1);
  assert.equal(numericSvd(a).decomposition!.numericalRank,2);
  assert.equal(numericSvd([[0]]).decomposition!.numericalRank,0);
  assert.equal(numericSvd(a,{maxWork:2}).status,"limit");
  assert.equal(numericSvd([Array(32).fill(1)]).status,"limit");
});

import { solveMathematicalOdeSystem, sampleOdeSegment } from "../../../packages/core/src/mathematicalOde";
const adaptive={method:"adaptive-rk4" as const,stepSize:2,absoluteTolerance:1e-11,relativeTolerance:1e-10,denseOutput:true};
it("localizes a bracketed event only on accepted steps, clipping dense output",()=>{
  const r=solveMathematicalOdeSystem({timeId:"t",stateIds:["y"],initialState:[1],start:0,end:2,
    settings:{...adaptive,terminalEvent:{component:0,level:2,direction:1}},
    evaluateRhs:(_,y)=>({status:"value",reason:"growth",values:y,work:1})});
  assert.equal(r.reason,"terminal-event");
  assert.ok(r.rejectedSteps>0 && r.segments!.length===r.acceptedSteps);
  assert.ok(Math.abs(r.event!.time-Math.log(2))<1e-7);
  assert.ok(Math.abs(sampleOdeSegment(r.segments![0],.001)[0]-Math.exp(.001))<1e-7);
  assert.throws(()=>sampleOdeSegment(r.segments!.at(-1)!,r.event!.time+.001));
});
it("measures maximum accepted-state energy drift of the unit oscillator",()=>{
  const r=solveMathematicalOdeSystem({timeId:"t",stateIds:["q","p"],initialState:[1,0],start:0,end:2*Math.PI,
    settings:{...adaptive,unitOscillatorEnergy:true},
    evaluateRhs:(_,[q,p])=>({status:"value",reason:"oscillator",values:[p,-q],work:2})});
  assert.equal(r.status,"completed");
  assert.ok(r.maxEnergyDrift!<1e-8);
});
