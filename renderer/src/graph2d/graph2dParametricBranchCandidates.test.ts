import { expect,it } from "vitest";
import { createBoundedParametricEvaluator } from "../../../packages/core/src/graph2dParametricJets";
import { findParametricPairCandidates } from "../../../packages/core/src/graph2dParametricBranchCandidates";
import { singularityCurve } from "./parametricSingularityFixtures";
const run=(x:string,y:string,min=-2,max=2,maxEvaluations=12000)=>{
  const object=singularityCurve(x,y,min,max);const e=createBoundedParametricEvaluator({object,interval:object.domain,maxEvaluations});
  return {e,...findParametricPairCandidates(e,1e-6)};
};
it.each([0,.137,.173])("discovers near-parallel off-grid contact candidates at shift %s",a=>{
  const u=`(t-${a})`,r=run(`${u}^2-1`,`${u}*(${u}^2-1)^2`);
  const local=r.candidates.filter(c=>Math.abs(c.firstParameter-(a-1))<.1&&Math.abs(c.secondParameter-(a+1))<.1);
  expect(local.length).toBeGreaterThan(0);
  if(a!==0)expect(local.some(c=>!c.chordIntersects)).toBe(true);
});
it("discovers the existing nodal cubic pair",()=>{
  expect(run("t^2-1","t*(t^2-1)").candidates.some(c=>Math.abs(c.firstParameter+1)<.05&&Math.abs(c.secondParameter-1)<.05)).toBe(true);
});
it("excludes a regular circle's sole closure seam and does not bridge an authored hole",()=>{
  expect(run("cos(t)","sin(t)",0,2*Math.PI).candidates).toEqual([]);
  const r=run("t^2-1","t*(t^2-1)^2+0/(t-1)");
  expect(r.diagnostics).toContain("possible-domain-boundary");
  expect(r.candidates.every(c=>!(c.second.min<=1&&c.second.max>=1))).toBe(true);
});
it("bounds attempts even if the raw evaluation budget runs out",()=>{
  const r=run("sin(100*t)","cos(101*t)",-2,2,40);
  expect(r.status).toBe("incomplete");expect(r.e.rawEvaluations).toBeLessThanOrEqual(40);expect(r.pairs).toBeLessThanOrEqual(128000);
});
