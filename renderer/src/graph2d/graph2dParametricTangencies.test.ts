import { expect,it } from "vitest";
import { createBoundedParametricEvaluator } from "../../../packages/core/src/graph2dParametricJets";
import { findParametricPairCandidates } from "../../../packages/core/src/graph2dParametricBranchCandidates";
import { refineParametricRegularPairs } from "../../../packages/core/src/graph2dParametricTangencies";
import { findParametricStationaryCandidates } from "../../../packages/core/src/graph2dParametricStationary";
import { singularityCurve } from "./parametricSingularityFixtures";
const run=(x:string,y:string,maxEvaluations=12000)=>{
  const object=singularityCurve(x,y);const e=createBoundedParametricEvaluator({object,interval:object.domain,maxEvaluations});
  const scan=findParametricPairCandidates(e,1e-6);return {e,scan,...refineParametricRegularPairs(e,scan,1e-6)};
};
it.each([0,.137,.173])("classifies a quadratic tangency including shifted seed phase %s",a=>{
  const u=`(t-${a})`,r=run(`${u}^2-1`,`${u}*(${u}^2-1)^2`);
  const events=r.events.filter(z=>z.kind==="tangential-touch");
  expect(events).toHaveLength(1);
  expect(events[0]!.firstParameter).toBeCloseTo(a-1,6);
  expect(events[0]!.secondParameter).toBeCloseTo(a+1,6);
  expect(events[0]!.contactOrder).toBe(2);expect(events[0]!.residual).toBeLessThan(1e-6);
  expect(r.events.some(z=>z.kind==="transverse")).toBe(false);
});
it("preserves a transverse crossing and separates the split pair after a contact bifurcation",()=>{
  expect(run("t^2-1","t*(t^2-1)").events.filter(z=>z.kind==="transverse")).toHaveLength(1);
  const r=run("t^2-1","t*((t^2-1)^2-.01)");
  const events=r.events.filter(z=>z.kind==="transverse");expect(events).toHaveLength(2);
  expect(events.map(z=>z.point.x).sort((a,b)=>a-b)[0]).toBeCloseTo(-.1,6);
  expect(events.map(z=>z.point.x).sort((a,b)=>a-b)[1]).toBeCloseTo(.1,6);
});
it.each([.01,1e-6,1e-12,1e-16])("does not assert contact for a positive near-miss gap %s",d=>{
  const r=run("t^2-1",`t*((t^2-1)^2+${d})`);expect(r.events.every(z=>z.kind==="unresolved")).toBe(true);
});
it.each([3,4])("does not force higher-order contact %s into quadratic touch or transverse",k=>{
  const r=run("t^2-1",`t*(t^2-1)^${k}`);expect(r.events.every(z=>z.kind==="unresolved")).toBe(true);
});
it("preserves the shared raw-expression budget",()=>{
  const r=run("t^2-1","t*(t^2-1)^2",40);expect(r.status).toBe("incomplete");expect(r.e.rawEvaluations).toBeLessThanOrEqual(40);
});

it("shares one work budget between cusp and branch analysis, leaving mixed meetings unresolved",()=>{
  const object=singularityCurve("t^2*(t-1)","t^3*(t-1)",-.5,1.5);
  const e=createBoundedParametricEvaluator({object,interval:object.domain,maxEvaluations:12000});
  const stationary=findParametricStationaryCandidates(e);
  expect(stationary.candidates.some(z=>z.kind==="ordinary-cusp"&&Math.abs(z.parameter)<1e-6)).toBe(true);
  const branches=refineParametricRegularPairs(e,findParametricPairCandidates(e,1e-6),1e-6);
  expect(branches.events.every(z=>z.kind==="unresolved")).toBe(true);
  expect(branches.status).toBe("incomplete");expect(e.rawEvaluations).toBeLessThanOrEqual(12000);
});
