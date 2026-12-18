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
