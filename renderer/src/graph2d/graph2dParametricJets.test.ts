import { expect, it } from "vitest";
import { createBoundedParametricEvaluator } from "../../../packages/core/src/graph2dParametricJets";
import { singularityCurve } from "./parametricSingularityFixtures";
const evaluator = (x:string,y:string,maxEvaluations=12000) => {
  const object=singularityCurve(x,y); return createBoundedParametricEvaluator({ object, interval:object.domain,maxEvaluations });
};
it("evaluates exact analytical cusp jets and caches raw evaluation charges",()=>{
  const e=evaluator("t^2","t^3");
  expect(e.jet(0,1).value).toEqual({x:0,y:0});
  expect(e.jet(0,2).value).toEqual({x:2,y:0});
  expect(e.jet(0,3).value).toEqual({x:0,y:6});
  const spent=e.rawEvaluations; e.jet(0,3); e.point(0); expect(e.rawEvaluations).toBe(spent);
  expect(spent).toBe(8);
});
it("computes shifted and trigonometric jets by native symbolic rules",()=>{
  const shifted=evaluator("2+3*(t-.137)^2","-1+5*(t-.137)^3");
  expect(shifted.jet(.137,2).value).toEqual({x:6,y:0});
  expect(shifted.jet(.137,3).value).toEqual({x:0,y:30});
  const cycloid=evaluator("t-sin(t)","1-cos(t)");
  expect(cycloid.jet(0,2).value?.y).toBeCloseTo(1);
  expect(cycloid.jet(0,3).value?.x).toBeCloseTo(1);
});
it("rejects original expression holes and nonsmooth finite differences",()=>{
  const hole=evaluator("t^2","t^3+0/(t-1)");
  expect(hole.jet(1,1).value).toBeNull();
  expect(hole.domainIsSafe(.9,1.1)).toBe(false);
  const corner=evaluator("t","abs(t)");
  expect(corner.jet(0,1).value).toBeNull();
  expect(corner.jet(.7,1).value?.y).toBeCloseTo(1,5);
});
it("counts every raw expression evaluation and respects cancellation",()=>{
  const e=evaluator("t^2","t^3",3);
  expect(e.jet(0,1).value).toBeNull(); expect(e.rawEvaluations).toBe(3);
  expect(e.stoppedBy).toBe("evaluation-limit");
  const object=singularityCurve("t","t"); const c=new AbortController(); c.abort();
  const cancelled=createBoundedParametricEvaluator({object,interval:object.domain,maxEvaluations:40,signal:c.signal});
  expect(cancelled.jet(0,1).value).toBeNull();expect(cancelled.rawEvaluations).toBe(0);
  expect(cancelled.stoppedBy).toBe("cancelled");
});
