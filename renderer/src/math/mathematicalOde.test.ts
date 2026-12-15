import { describe,it } from "vitest";
import assert from "node:assert/strict";
import { parseMathematicalExpression } from "../../../packages/core/src/mathematicalParser";
import { solveMathematicalOde, type MathematicalOdeRequest, type MathematicalOdeMethod } from "../../../packages/core/src/mathematicalOde";
const ast=(source:string,ids=["t","y"])=>{
  const r=parseMathematicalExpression(source,ids.map(id=>({id,name:id})));
  if(!r.ok)throw Error(r.diagnostic.message);return r.ast;
};
const exp=(method:MathematicalOdeMethod,settings:Partial<MathematicalOdeRequest["settings"]>={},overrides:Partial<MathematicalOdeRequest>={})=>
  solveMathematicalOde({rhs:[ast("y")],timeId:"t",stateIds:["y"],initialState:[1],start:0,end:1,settings:{method,stepSize:.1,...settings},...overrides});
const error=(r:ReturnType<typeof exp>,reference:number)=>{
  assert.equal(r.status,"completed",r.reason);return Math.abs(r.finalPoint!.state[0]!-reference);
};
describe("MK-C06 native ODE integration",()=>{
  it("Euler and RK4 converge on y'=y; RK4 has fourth-order fixture accuracy",()=>{
    const e1=error(exp("euler",{stepSize:.1}),Math.E),e2=error(exp("euler",{stepSize:.05}),Math.E);
    assert.ok(e2<.6*e1);
    const r1=error(exp("rk4",{stepSize:.2}),Math.E),r2=error(exp("rk4",{stepSize:.1}),Math.E);
    assert.ok(r2<r1/12);assert.ok(r2<3e-6);
  });
  it("adaptive RK4 rejects an oversized step, records local estimates, and hits target",()=>{
    const r=exp("adaptive-rk4",{stepSize:1,absoluteTolerance:1e-10,relativeTolerance:1e-10});
    assert.ok(error(r,Math.E)<1e-8);assert.ok(r.rejectedSteps>0);assert.equal(r.finalPoint!.time,1);
    assert.ok(r.attempts.filter(a=>a.accepted).every(a=>a.scaledError!==null&&a.scaledError<=1));
    assert.equal(r.trajectory.length,r.acceptedSteps+1);assert.equal(r.attempts.length,r.acceptedSteps+r.rejectedSteps);
  });
  it("integrates harmonic oscillator systems and improves energy with smaller RK4 steps",()=>{
    const run=(stepSize:number)=>solveMathematicalOde({rhs:[ast("v",["t","q","v"]),ast("-q",["t","q","v"])],
      timeId:"t",stateIds:["q","v"],initialState:[1,0],start:0,end:2*Math.PI,settings:{method:"rk4",stepSize}});
    const a=run(.2),b=run(.1);assert.equal(a.status,"completed");assert.equal(b.status,"completed");
    const dist=(r:typeof a)=>Math.hypot(r.finalPoint!.state[0]!-1,r.finalPoint!.state[1]!);
    assert.ok(dist(b)<dist(a)/10);assert.ok(dist(b)<1e-5);
    assert.ok(Math.abs(b.finalPoint!.state.reduce((s,v)=>s+v*v,0)-1)<1e-5);
    assert.equal(b.stability.initialJacobianInfinityNorm,1);
  });
  it("uses time and fixed parameters, supports reverse and zero-length intervals",()=>{
    const r=solveMathematicalOde({rhs:[ast("a*t",["t","y","a"])],timeId:"t",stateIds:["y"],initialState:[0],start:0,end:2,
      bindings:{a:3},settings:{method:"rk4",stepSize:.3}});
    assert.equal(r.status,"completed");assert.ok(Math.abs(r.finalPoint!.state[0]!-6)<1e-12);
    const backwards=exp("rk4",{stepSize:.02},{start:1,end:0,initialState:[Math.E]});
    assert.ok(error(backwards,1)<1e-8);assert.equal(backwards.finalPoint!.time,0);
    const zero=exp("euler",{}, {start:1,end:1});assert.equal(zero.status,"completed");assert.equal(zero.trajectory.length,1);assert.equal(zero.evaluations,0);
  });
  it("flags large initial scaled Jacobian and declared stiff problems",()=>{
    const r=exp("euler",{stepSize:.5},{rhs:[ast("-20*y")]});
    assert.equal(r.stability.warning,"large-initial-scaled-jacobian");assert.equal(r.stability.initialScaledNorm,10);
    assert.equal(exp("rk4",{}, {problemClass:"stiff"}).status,"unsupported");
  });
  it("retains accepted points on work, attempt, step, and minimum-step exhaustion",()=>{
    const r=exp("rk4",{maxSteps:2,stabilityCheck:false});assert.equal(r.status,"unconverged");assert.equal(r.trajectory.length,3);assert.ok(r.finalPoint!.time<1);
    const limited=exp("rk4",{maxEvaluations:5,stabilityCheck:false});assert.equal(limited.status,"limit");assert.equal(limited.acceptedSteps,1);
    const adaptive=exp("adaptive-rk4",{stepSize:1,minStep:.75,absoluteTolerance:1e-12,relativeTolerance:0});
    assert.equal(adaptive.status,"unconverged");assert.equal(adaptive.reason,"minimum-step-or-possible-stiffness");assert.equal(adaptive.acceptedSteps,0);
    const attempt=exp("adaptive-rk4",{stepSize:1,maxAttempts:1,absoluteTolerance:1e-12,relativeTolerance:0});
    assert.equal(attempt.status,"unconverged");assert.equal(attempt.attempts.length,1);
    assert.equal(exp("rk4",{maxWork:1,stabilityCheck:false}).status,"limit");
  });
  it("diagnoses invalid RHS, invalid inputs, time-resolution and domain failures",()=>{
    const bad=exp("rk4",{stabilityCheck:false},{rhs:[ast("1/y")],initialState:[0]});
    assert.equal(bad.status,"invalid");assert.equal(bad.invalidSample!.code,"singularity");assert.equal(bad.invalidSample!.time,0);assert.equal(bad.acceptedSteps,0);
    assert.equal(exp("rk4",{}, {initialState:[1,2]}).status,"invalid");
    assert.equal(exp("rk4",{}, {bindings:{y:2}}).status,"invalid");
    assert.equal(exp("rk4",{}, {end:Infinity}).status,"unsupported");
    const resolution=exp("rk4",{stepSize:1},{start:2**53,end:2**53+4});assert.equal(resolution.status,"unconverged");
  });
  it("supports deterministic cancellation and expired deadline",()=>{
    const request:MathematicalOdeRequest={rhs:[ast("y")],timeId:"t",stateIds:["y"],initialState:[1],start:0,end:1,settings:{method:"rk4",stepSize:.1}};
    assert.equal(solveMathematicalOde(request,{deadlineMs:0}).status,"limit");
    let ticks=0;const r=solveMathematicalOde(request,{shouldCancel:()=>++ticks>25});
    assert.equal(r.status,"cancelled");assert.ok(r.finalPoint!.time<1);
    const c=new AbortController();c.abort();assert.equal(solveMathematicalOde(request,{signal:c.signal}).status,"cancelled");
  });
});
