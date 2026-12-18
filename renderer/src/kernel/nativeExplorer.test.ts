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

import {odeStudy,growth,oscillator} from "./nativeExplorer";
it("runs editable scalar and two-state problems with a terminal event and oscillator drift",()=>{
  const a=odeStudy(growth),b=odeStudy(oscillator);
  assert.ok(Math.abs(a.event!.time-Math.log(2))<1e-6);
  assert.equal(b.status,"completed",b.reason);
  assert.ok(b.maxEnergyDrift!<1e-6);
  assert.throws(()=>odeStudy({...growth,method:"euler"}));
});
