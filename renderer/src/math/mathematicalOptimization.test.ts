import { describe,it } from "vitest";
import assert from "node:assert/strict";
import { parseMathematicalExpression } from "../../../packages/core/src/mathematicalParser";
import { optimizeMathematicalExpression, type MathematicalOptimizationRequest, type MathematicalOptimizationMethod } from "../../../packages/core/src/mathematicalOptimization";
const ast=(source:string,ids=["x","y"])=>{
  const r=parseMathematicalExpression(source,ids.map(id=>({id,name:id})));
  if(!r.ok)throw Error(r.diagnostic.message);return r.ast;
};
const run=(method:MathematicalOptimizationMethod,settings:Partial<MathematicalOptimizationRequest["settings"]>={},override:Partial<MathematicalOptimizationRequest>={})=>
  optimizeMathematicalExpression({objective:ast("(x-3)^2+2*(y+1)^2"),variableIds:["x","y"],initialPoint:[0,0],settings:{method,...settings},...override});
describe("MK-C06 native unconstrained optimization",()=>{
  it("gradient descent converges on a quadratic with monotone accepted objectives",()=>{
    const r=run("gradient-descent");assert.equal(r.status,"converged",r.reason);
    assert.ok(Math.hypot(r.finalPoint!.point[0]!-3,r.finalPoint!.point[1]!+1)<1e-8);
    assert.ok(r.finalPoint!.gradientNorm<=1e-8);assert.ok(r.rejectedTrials>0);
    assert.equal(r.stationaryType,"positive-curvature");
    r.trajectory.slice(1).forEach((p,i)=>assert.ok(p.value<r.trajectory[i]!.value));
  });
  it("Newton uses C04 Hessian solve and converges in a single step on the quadratic",()=>{
    const r=run("safeguarded-newton");assert.equal(r.status,"converged",r.reason);assert.equal(r.iterations,1);
    assert.equal(r.trajectory[1]!.direction,"newton");assert.equal(r.newtonFallbacks,0);
    assert.ok(r.finalPoint!.value<1e-25);assert.ok(Math.abs(r.minimumHessianEigenvalue!-2)<1e-10);
  });
  it("Newton falls back on a singular or non-descent Hessian direction",()=>{
    const r=run("safeguarded-newton",{maxIterations:1},{objective:ast("x^4-x",["x"]),variableIds:["x"],initialPoint:[0]});
    assert.equal(r.newtonFallbacks,1);assert.equal(r.trajectory[1]!.direction,"gradient-fallback");assert.ok(r.trajectory[1]!.value<r.trajectory[0]!.value);
    const b=run("safeguarded-newton",{maxIterations:1},{objective:ast("-x^2",["x"]),variableIds:["x"],initialPoint:[1]});
    assert.equal(b.trajectory[1]!.fallbackReason,"non-descent-newton-direction");assert.ok(b.finalPoint!.value<-1);
  });
  it("distinguishes stationary maxima, saddles and degenerate curvature from qualified positive curvature",()=>{
    for(const source of ["-x^2-y^2","x^2-y^2"]){
      const r=run("safeguarded-newton",{}, {objective:ast(source),initialPoint:[0,0]});
      assert.equal(r.status,"stationary");assert.equal(r.stationaryType,"negative-curvature");
    }
    const flat=run("gradient-descent",{}, {objective:ast("x^4+y^4"),initialPoint:[0,0]});
    assert.equal(flat.status,"stationary");assert.equal(flat.stationaryType,"indeterminate");
  });
  it("uses fixed parameters, rejects constrained optimization and validates scope",()=>{
    const r=run("safeguarded-newton",{}, {objective:ast("(x-a)^2",["x","a"]),variableIds:["x"],initialPoint:[0],bindings:{a:4}});
    assert.equal(r.status,"converged");assert.ok(Math.abs(r.finalPoint!.point[0]!-4)<1e-10);
    assert.equal(run("gradient-descent",{}, {problemClass:"constrained"}).status,"unsupported");
    assert.equal(run("gradient-descent",{}, {initialPoint:[0]}).status,"invalid");
    assert.equal(run("gradient-descent",{}, {bindings:{x:1}}).status,"invalid");
  });
  it("backtracks across invalid domain trial points without publishing them",()=>{
    const r=run("gradient-descent",{initialStep:10,maxIterations:4},{objective:ast("x-ln(x)",["x"]),variableIds:["x"],initialPoint:[2]});
    assert.ok(r.rejectedTrials>0);assert.ok(r.trajectory.every(p=>p.point[0]!>0));
    assert.ok(r.trajectory.length>1);assert.equal(r.lastRejectedTrialDiagnostic?.code,"domain");
  });
  it("stops at nondifferentiable initial points and invalid objective domains",()=>{
    const r=run("gradient-descent",{}, {objective:ast("abs(x)",["x"]),variableIds:["x"],initialPoint:[0]});
    assert.equal(r.status,"invalid");assert.equal(r.diagnostic?.code,"nondifferentiable");assert.equal(r.trajectory.length,0);
    assert.equal(run("gradient-descent",{}, {objective:ast("ln(x)",["x"]),variableIds:["x"],initialPoint:[-1]}).status,"invalid");
  });
  it("bounds line search, iterations and work without false convergence",()=>{
    const a=run("gradient-descent",{initialStep:100,maxBacktracks:1});assert.equal(a.status,"unconverged");assert.equal(a.reason,"armijo-line-search-failed");assert.equal(a.trajectory.length,1);
    const b=run("gradient-descent",{initialStep:.01,maxIterations:1});assert.equal(b.status,"unconverged");assert.equal(b.iterations,1);
    assert.equal(run("gradient-descent",{maxEvaluations:1}).status,"limit");
    assert.equal(run("safeguarded-newton",{maxWork:1}).status,"limit");
  });
  it("supports deadline and deterministic cancellation",()=>{
    const request:MathematicalOptimizationRequest={objective:ast("(x-3)^2+2*(y+1)^2"),variableIds:["x","y"],initialPoint:[0,0],settings:{method:"gradient-descent",initialStep:.01}};
    assert.equal(optimizeMathematicalExpression(request,{deadlineMs:0}).status,"limit");
    let ticks=0;const r=optimizeMathematicalExpression(request,{shouldCancel:()=>++ticks>20});assert.equal(r.status,"cancelled");
    assert.ok(r.finalPoint===null||r.finalPoint.gradientNorm>1e-8);
  });
});

it("reports active bounds and a vanishing projected gradient at a constrained minimum",()=>{
  for(const method of ["gradient-descent","safeguarded-newton"] as const){
    const bounds={lower:[0],upper:[2]};
    const result=run(method,{},{bounds,initialPoint:[0],variableIds:["x"],objective:ast("(x-3)^2")});
    assert.equal(result.status,"converged");
    assert.deepEqual(result.finalPoint!.point,[2]);
    assert.deepEqual(result.finalPoint!.activeBounds,["upper"]);
    assert.equal(result.finalPoint!.gradientNorm,2);
    assert.equal(result.finalPoint!.projectedGradientNorm,0);
    assert.ok(result.trajectory.every(p=>p.feasible));
    assert.equal(run(method,{},{bounds,initialPoint:[3],variableIds:["x"]}).status,"invalid");
    const mixed=run(method,{},{bounds:{lower:[0,-2],upper:[2,1]},initialPoint:[2,0]});
    assert.deepEqual(mixed.finalPoint!.point,[2,-1]);
  }
});
