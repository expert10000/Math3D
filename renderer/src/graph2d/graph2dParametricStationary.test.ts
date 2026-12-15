import { expect,it } from "vitest";
import { createBoundedParametricEvaluator } from "../../../packages/core/src/graph2dParametricJets";
import { findParametricStationaryCandidates } from "../../../packages/core/src/graph2dParametricStationary";
import { singularityCurve, singularityFixtures } from "./parametricSingularityFixtures";
const run=(x:string,y:string,min=-1,max=1,includeMin=true,maxEvaluations=12000)=>{
  const object=singularityCurve(x,y,min,max,{includeMin});
  const e=createBoundedParametricEvaluator({object,interval:object.domain,maxEvaluations});
  return {e,...findParametricStationaryCandidates(e)};
};
it.each(singularityFixtures.filter(f=>["F06","F07","F12"].includes(f.id)))("recognizes ordinary cusp $id", f=>{
  const r=run(f.x,f.y,f.bounds[0],f.bounds[1]);
  expect(r.candidates).toHaveLength(1);
  expect(r.candidates[0]?.kind).toBe("ordinary-cusp");
  expect(r.candidates[0]?.parameter).toBeCloseTo(f.parameters[0]!,7);
  expect(r.candidates[0]?.limitingTangent).not.toBeNull();
});
it.each([ ["t^3","t^6"], ["t^2","0"] ])("does not promote other stationary jets to cusps: %s %s",(x,y)=>{
  expect(run(x!,y!).candidates.map(c=>c.kind)).toEqual(["stationary"]);
});
it("does not invent zero velocity from a corner or a regular inflection",()=>{
  expect(run("t","abs(t)").candidates).toEqual([]);
  expect(run("t","t^3").candidates).toEqual([]);
  expect(run("0","0").diagnostics).toContain("degenerate-or-unresolved-region");
});
it("handles an included stationary endpoint separately, excludes an open endpoint",()=>{
  expect(run("t^2","t^3",0,1).candidates.map(c=>c.kind)).toEqual(["stationary-endpoint"]);
  expect(run("t^2","t^3",0,1,false).candidates).toEqual([]);
});
it("reports exhausted work without exceeding the budget",()=>{
  const r=run("t^2","t^3",-1,1,true,40);expect(r.status).toBe("incomplete");expect(r.e.rawEvaluations).toBeLessThanOrEqual(40);
});

it("does not assert a cusp for an arbitrarily small nonzero normal velocity",()=>{
  const r=run("t^2","t^3+1e-18*t");
  expect(r.candidates.every(c=>c.kind!=="ordinary-cusp")).toBe(true);
});

it.each([["t^2","t^5",2],["t^4","t^5",4]])("qualifies selected higher cusp %s, %s",(x,y,m)=>{
 const result=run(x as string,y as string);expect(result.candidates.map(c=>c.kind)).toEqual(["higher-cusp"]);expect(result.candidates[0]?.cuspOrders).toEqual([m,5]);
});
it("does not infer a cusp from even-order retracing or a lower even normal jet",()=>{
 expect(run("t^2","t^4").candidates[0]?.kind).toBe("stationary");
 expect(run("t^2","t^4+t^5").candidates[0]?.kind).toBe("stationary");
});
