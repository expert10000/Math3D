import {it} from "vitest";
import assert from "node:assert/strict";
import {matrixStudy} from "./nativeExplorer";
it("keeps exact decimal rank independent of the selected SVD threshold",()=>{
  const text="1 0\n0 0.00000001";
  const high=matrixStudy(text,"1e-7");
  assert.equal(high.exactRank,2);assert.equal(high.numericalRank,1);
  assert.equal(matrixStudy(text,"1e-10").numericalRank,2);
  assert.throws(()=>matrixStudy("1;1 2","1e-7"));
  assert.throws(()=>matrixStudy("1 2","0"));
});
