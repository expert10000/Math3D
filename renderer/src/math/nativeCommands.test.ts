import {it} from "vitest";
import assert from "node:assert/strict";
import {nativeMatrixExamples,runNativeCommand as run} from "../../../packages/core/src/nativeCommands";
import {phiPlusResource} from "../../../packages/core/src/quantumTeleportation";
import {densityFromState} from "../../../packages/core/src/quantumDensity";

const near=(x:unknown,y:number)=>assert.ok(Math.abs(Number(x)-y)<1e-12,String(x)+" vs "+y);
it("evaluates the WL046–052 catalog examples in a standalone numeric cell",()=>{
  const results=nativeMatrixExamples.map(s=>run(s));
  near(results[0],Math.PI);near(results[1],11);near(results[2],-2);
  assert.deepEqual(results[3],[[1,3],[2,4]]);
  assert.deepEqual(results[4],[2,3]);assert.deepEqual(results[5],[[.5,0],[0,.25]]);
  assert.deepEqual(results[6],[[1,0],[0,1]]);
  near(run("Tr[MatrixPower[HadamardMatrix[2],2]]"),2);
  const bell=results[8] as number[];
  near(bell[0],Math.SQRT1_2);near(bell[3],Math.SQRT1_2);near(bell[1],0);near(bell[2],0);
});
it("reuses certified real solvers and enforces shape, conditioning and work limits",()=>{
  assert.deepEqual(run("Diagonal[MatrixPower[DiagonalMatrix[{2,4}],-2]]"),[.25,.0625]);
  near(run("Det[{{0,1},{1,0}}]"),-1);near(run("Det[{{1,1},{1,1}}]"),0);
  near(run("Tr[Conjugate[PauliMatrix[2]] . PauliMatrix[2]]"),-2);
  for(const s of ["UnitVector[3,0]","UnitVector[2,3]","Inverse[{{1,1},{1,1}}]","Det[PauliMatrix[2]]",
    "MatrixPower[IdentityMatrix[2],65]","LinearSolve[{{1,0},{0,0.00000000000001}},{1,1}]",
    "HadamardMatrix[3]","M3DTeleport[message,resource]","Run[1]","N[Pi,50]"])
    assert.throws(()=>run(s),s);
});
it("uses the current message and resource for nested protocol commands",()=>{
  const message=densityFromState([.6,[0,.8]]).matrix;
  for(const p of [0,.5,1]){
    const ctx={message,resource:phiPlusResource(p)};
    near(run("M3DQubitFidelity[message,M3DTeleport[message,resource]]",ctx),1-p/2);
    near(run("M3DTeleportationAverage[resource]",ctx),1-p/2);
  }
});
