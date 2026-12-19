import {it} from "vitest";
import assert from "node:assert/strict";
import {inspectIntegralIdentities} from "../../../packages/core/src/mathematicalIntegralIdentities";
it("reverses flux and circulation while retaining torus total K",()=>{
  const a=inspectIntegralIdentities(32,1),b=inspectIntegralIdentities(32,-1);
  for(const key of ["sphereFlux","circulation","curlFlux"] as const){
    const target=key==="sphereFlux"?4*Math.PI:2*Math.PI;
    assert.ok(Math.abs(a[key].continuous.value-target)<1e-10);
    assert.ok(Math.abs(b[key].continuous.value+target)<1e-10);
    assert.equal(a[key].discrete,-b[key].discrete);
    assert.ok(a[key].absoluteError<.02*target);
  }
  assert.ok(Math.abs(a.circulation.discrete-a.curlFlux.discrete)<1e-12);
  assert.deepEqual(a.torusTotalK,b.torusTotalK);
  assert.ok(a.torusTotalK.absoluteError<1e-10&&Math.abs(a.torusTotalK.continuous.value)<1e-10);
});
it("reduces spherical flux error under refinement and rejects invalid discretizations",()=>{
  assert.ok(inspectIntegralIdentities(32,1).sphereFlux.absoluteError<.3*inspectIntegralIdentities(16,1).sphereFlux.absoluteError);
  for(const n of [0,17,1000])assert.throws(()=>inspectIntegralIdentities(n,1));
});
