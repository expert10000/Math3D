import {it,expect} from "vitest";
import {integrateEmbedded,parseMathematicalExpression} from "@math3d/core";
function run(s:string,lower:number,upper:number,breakpoints:number[]=[],maxEvaluations=16385){
  const p=parseMathematicalExpression(s,[{id:"x",name:"x"}]);
  if(!p.ok)throw Error(p.diagnostic.message);
  return integrateEmbedded({expression:p.ast,variable:"x",lower,upper,breakpoints,maxEvaluations});
}
it("checks independent embedded estimates on smooth, broken and endpoint integrals",()=>{
  for(const [result,target] of [[run("exp(-x^2)",-6,6),Math.sqrt(Math.PI)],
    [run("abs(x-1)",3,-1,[1]),-4],[run("1/sqrt(x)",0,1),2],[run("sqrt(x)",0,1),2/3]] as const){
    expect(result.status).toBe("converged");
    expect(result.estimate).toBeCloseTo(target,8);
    expect(result.estimatedError!).toBeLessThanOrEqual(1e-9);
    expect(result.evaluations%15).toBe(0);
  }
  expect(run("abs(x-1)",-1,3,[1]).panels).toHaveLength(2);
});
it("resolves affine phases or returns a budget failure and rejects unreviewed poles",()=>{
  const r=run("sin(400*x)",0,1);
  expect(r.status).toBe("converged");
  expect(r.estimate).toBeCloseTo((1-Math.cos(400))/400,10);
  expect(run("sin(400*x)",0,1,[],30).status).toBe("unconverged");
  expect(run("1/x",-1,1).status).toBe("divergent");
  expect(run("1/(x-1)",0,2).status).toBe("unsupported");
  expect(run("x",0,1,[1]).status).toBe("unsupported");
});
it("distinguishes reciprocal tails, poles and reversed bounds",()=>{
  expect(run("1/x",2,1).estimate).toBeCloseTo(-Math.log(2),10);
  expect(run("1/x^2",0,1).status).toBe("divergent");
  expect(run("1/x^2",1,2).estimate).toBeCloseTo(.5,10);
});
