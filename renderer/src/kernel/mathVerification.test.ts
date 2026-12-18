import { it } from "vitest";
import assert from "node:assert/strict";
import { parseOperation, nativeOperation, normalizeOutput } from "./mathProviders";
import { verifyMath, matrixCheck, numericCheck, eigenCheck, torusCheck } from "./mathVerification";

it("rejects deliberately wrong exact claims independently of execution success",()=>{
  for(const method of ["differentiate","factor","integrate","rationalRoots"] as const) {
    const input=parseOperation("x^2-1",method,"real");
    const result=normalizeOutput(input,nativeOperation(input));
    assert.equal(verifyMath(input,result).status,"proven");
    const bad=method==="factor"?[["1"],["1","1"],["1","1"]]:["3"];
    assert.equal(verifyMath(input,{...result,value:bad}).status,"discrepant");
  }
});
it("checks rational inverse and triangle boundary composition",()=>{
  assert.equal(matrixCheck([["1/2","0"],["0","1"]],[["2","0"],["0","1"]],"identity").status,"proven");
  const edges=[["-1","0","1"],["1","-1","0"],["0","1","-1"]];
  assert.equal(matrixCheck(edges,[["1"],["1"],["1"]],"zero").status,"proven");
  assert.equal(matrixCheck(edges,[["1"],["1"],["-1"]],"zero").status,"discrepant");
  assert.equal(matrixCheck(edges,[["1"]],"zero").status,"inconclusive");
});
it("never upgrades floating point agreement to proof",()=>{
  const a=[[1,0],[0,2]];
  assert.equal(eigenCheck(a,[1,0],1).status,"numerical-agreement");
  assert.equal(eigenCheck(a,[0,1],1).status,"discrepant");
  assert.equal(eigenCheck(a,[0,0],1).status,"inconclusive");
  assert.equal(numericCheck(NaN,1,1e-8,"sample").status,"inconclusive");
  assert.equal(torusCheck().status,"numerical-agreement");
  assert.ok(torusCheck(64).residual! < torusCheck(32).residual!);
});
it("checks rank and determinant by independent minor expansion",()=>{
  for(const [method,text] of [["rank","1/2 1 3; 1 2 6"],["determinant","0 1 2; 3 4 5; 6 7 9"]] as const){
    const r=parseOperation(text,method,"real");
    const result=normalizeOutput(r,nativeOperation(r));
    assert.equal(verifyMath(r,result).status,"proven");
    assert.equal(verifyMath(r,{...result,value:"0"}).status,"discrepant");
  }
});
