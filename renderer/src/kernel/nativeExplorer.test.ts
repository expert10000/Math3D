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

import {optimizationStudy,boxExample} from "./nativeExplorer";
it("recomputes active sides and gradient residuals for both methods",()=>{
  for(const method of ["gradient-descent","safeguarded-newton"] as const){
    const r=optimizationStudy({...boxExample,method});
    assert.equal(r.finalPoint!.point[0],2);assert.equal(r.finalPoint!.projectedGradientNorm,0);
    assert.equal(r.finalPoint!.gradientNorm,2);assert.equal(r.finalPoint!.activeBounds![0],"upper");
    assert.equal(optimizationStudy({...boxExample,method,constrained:false}).finalPoint!.point[0],3);
    assert.equal(optimizationStudy({...boxExample,method,upper:"-1"}).status,"invalid");
  }
});

import {precisionStudy} from "./nativeStudyPrecision";
it("measures cancellation and hidden rounding before any floating reference conversion",()=>{
  assert.equal(precisionStudy("(x+1)-x","10000000000000000",10).rows[1].absolute,"1");
  const tenth=precisionStudy("x","0.1",6);
  assert.equal(tenth.rows[0].absolute,"0");
  assert.equal(tenth.rows[1].absolute,"1/180143985094819840");
  assert.equal(precisionStudy("x","0",4).rows[1].relative,"undefined at zero");
});
