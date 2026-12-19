import {it} from "vitest";
import assert from "node:assert/strict";
import {bellExamples,runBellCommand} from "../../../packages/core/src/bellCommands";
import {optimalCHSH} from "../../../packages/core/src/bellCorrelations";
import {densityFromState} from "../../../packages/core/src/quantumDensity";
const q=Math.SQRT1_2,rho=densityFromState([q,0,0,[0,-q]]).matrix;
const settings=optimalCHSH(rho).settings;
const run=(s:string)=>runBellCommand(s,rho,settings);
it("runs Wolfram numerical expressions and explicit Math3D heads against the same bindings",()=>{
  const results=bellExamples.map(run);
  for(const i of [0,2,5,6])assert.ok(Math.abs(Number(results[i])-2*Math.SQRT2)<1e-12);
  assert.ok(Math.abs(Number(results[1])+1)<1e-12);
  assert.ok(Math.abs(Number(results[7])-1)<1e-12);
  assert.equal(results[4],0);
  assert.deepEqual(results[3],run("t"));
  assert.deepEqual(run("Eigenvalues[{{1,0},{0,-3}}]"),[-3,1]);
  assert.equal(run("Tr[Dot[PauliMatrix[2],ConjugateTranspose[PauliMatrix[2]]]]"),2);
});
it("fails closed on effects, unsupported heads, invalid shapes and resource limits",()=>{
  for(const s of ["","rho=1","Run[1]","Tr[rho];1","tr[rho]","Tr[rho","Sqrt[-1]","1/0",
    "M3DCHSH[rho]","{1,2}.t","Eigenvalues[t,4]","{{1},{2}}","1+".repeat(200)+"1",
    "(".repeat(40)+"1"+")".repeat(40),"1".repeat(1025),"KroneckerProduct[rho,KroneckerProduct[rho,rho]]"])
    assert.throws(()=>run(s),s);
});
