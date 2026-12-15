import { describe, expect, it } from "vitest";
import { parseMathematicalExpression, compileMathematicalNumericExpression as compile, differentiateMathematicalNumericExpression,
  differentiateMathematicalNumericVector, verifyMathematicalNumericDerivative, compareMathematicalADWithSymbolic,
  differentiateMathematicalExpression, createMathematicalAssumptions, makeExactInteger, MATHEMATICAL_AD_LIMITS,
  compileGraph2DNumericPreview, compileRealNumericPreview, parseGraph2DExpression, type MathematicalNumericPlan } from "@math3d/core";
const ast=(source:string,ids=["x","y"])=>{
  const p=parseMathematicalExpression(source,ids.map(id=>({id,name:id})));
  if(!p.ok)throw Error(p.diagnostic.message);return p.ast;
};
const plan=(source:string,ids=["x","y"])=>compile(ast(source,ids));
const jet=(source:string,bindings:Record<string,number>,variables=["x"],order:1|2=2)=>{
  const r=plan(source,Object.keys(bindings)).differentiate(bindings,variables,{order});
  expect(r.status).toBe("value");if(r.status!=="value")throw Error(r.diagnostic.message);return r;
};
const close=(actual:readonly number[],expected:readonly number[],digits=10)=>{
  expect(actual).toHaveLength(expected.length);actual.forEach((v,i)=>expect(v).toBeCloseTo(expected[i],digits));
};
const closeMatrix=(actual:readonly (readonly number[])[],expected:readonly (readonly number[])[],digits=10)=>{
  expect(actual).toHaveLength(expected.length);actual.forEach((row,i)=>close(row,expected[i],digits));
};
describe("MK-C05 native forward-mode automatic differentiation",()=>{
  it("reuses C01 plans, respects variable order, and leaves original bindings unchanged",()=>{
    const p=plan("x^2*y+sin(x*y)"),b=Object.freeze({x:1.2,y:.7});
    expect(p).toBe(plan("x^2*y+sin(x*y)"));
    const r=p.differentiate(b,["y","x"],{order:2});
    expect(r.status).toBe("value");expect(r.variables).toEqual(["y","x"]);
    expect(r.value).toBe((p.evaluate(b) as {value:number}).value);
    expect(Object.isFrozen(r.gradient)).toBe(true);expect(Object.isFrozen(r.hessian?.[0])).toBe(true);
    expect(b).toEqual({x:1.2,y:.7});
    expect(p.differentiate(b,["x"],{order:1}).hessian).toBeNull();
  });
  it("preserves primal signed-zero behavior and differentiates existing Graph/Surface preview plans",()=>{
    const p=plan("-x");expect(Object.is(p.differentiate({x:0},["x"]).value,-0)).toBe(true);
    const graph=parseGraph2DExpression("log(x)",["x"]);
    if(!graph.ok)throw Error(graph.diagnostics[0]?.message ?? "Graph parse failed.");
    const g=compileGraph2DNumericPreview(graph.ast,["x"])!;
    expect(g.differentiate({x:10},["x"],{order:2}).gradient![0]).toBeCloseTo(1/(10*Math.LN10),12);
    const surface=compileRealNumericPreview("u*u+v*v",["u","v"])!;
    const r=surface.differentiate({u:2,v:3},["u","v"],{order:2});
    expect(r.status).toBe("value");expect(r.gradient).toEqual([4,6]);expect(r.hessian).toEqual([[2,0],[0,2]]);
  });
  it("checks seeded gradients and Hessians of x²y+sin(xy) against analytic formula",()=>{
    const p=plan("x^2*y+sin(x*y)");
    let seed=123456;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32*4-2;};
    for(let i=0;i<64;i++){
      const x=random(),y=random(),t=x*y,c=Math.cos(t),s=Math.sin(t);
      const r=p.differentiate({x,y},["x","y"],{order:2});
      expect(r.status).toBe("value");close(r.gradient!,[2*x*y+y*c,x*x+x*c]);
      closeMatrix(r.hessian!,[[2*y-y*y*s,2*x+c-x*y*s],[2*x+c-x*y*s,-x*x*s]]);
      expect(r.hessian![0][1]).toBe(r.hessian![1][0]);
    }
  });
  it("handles constants, independent variables, zero/negative integer powers and quotient rule",()=>{
    expect(plan("7").differentiate({},["x","y"],{order:2})).toMatchObject({status:"value",gradient:[0,0],hessian:[[0,0],[0,0]]});
    expect(plan("y").differentiate({y:3},["x"],{order:2})).toMatchObject({status:"value",gradient:[0],hessian:[[0]]});
    for(const [source,x,g,h] of [["x^2",0,0,2],["x^3",-2,12,-12],["x^1",0,1,0],["x^4",0,0,0],["x^(-2)",-2,.25,.375],["1/x",2,-.25,.25],["x/x",2,0,0]] as const){
      const r=jet(source,{x});close(r.gradient,[g]);closeMatrix(r.hessian!,[[h]]);
    }
  });
  it("differentiates variable powers in both directions",()=>{
    const x=2,y=3,l=Math.log(x),v=x**y,r=jet("x^y",{x,y},["x","y"]);
    close(r.gradient,[12,v*l]);closeMatrix(r.hessian!,[[12,4+12*l],[4+12*l,v*l*l]]);
    const z=jet("0^x",{x:2});expect(z.gradient).toEqual([0]);expect(z.hessian).toEqual([[0]]);
    const r0=jet("x^y",{x:2,y:0},["x","y"]);close(r0.gradient,[0,l]);closeMatrix(r0.hessian!,[[0,.5],[.5,l*l]]);
    const tiny=jet("x^y",{x:1e-310,y:0},["x","y"],1);close(tiny.gradient,[0,Math.log(1e-310)]);
  });
  it.each([
    ["sin(x)",.4,Math.cos(.4),-Math.sin(.4)],
    ["cos(x)",.4,-Math.sin(.4),-Math.cos(.4)],
    ["tan(x)",.4,1/Math.cos(.4)**2,2*Math.tan(.4)/Math.cos(.4)**2],
    ["asin(x)",.4,1/Math.sqrt(1-.4**2),.4/(1-.4**2)**1.5],
    ["acos(x)",.4,-1/Math.sqrt(1-.4**2),-.4/(1-.4**2)**1.5],
    ["atan(x)",.4,1/(1+.4**2),-2*.4/(1+.4**2)**2],
    ["sinh(x)",.4,Math.cosh(.4),Math.sinh(.4)],
    ["cosh(x)",.4,Math.sinh(.4),Math.cosh(.4)],
    ["tanh(x)",.4,1/Math.cosh(.4)**2,-2*Math.tanh(.4)/Math.cosh(.4)**2],
    ["exp(x)",.4,Math.exp(.4),Math.exp(.4)],
    ["ln(x)",2,.5,-.25],
    ["log2(x)",2,.5/Math.LN2,-.25/Math.LN2],
    ["log10(x)",2,.5/Math.LN10,-.25/Math.LN10],
    ["sqrt(x)",4,.25,-1/32],
    ["abs(x)",-2,-1,0],
  ] as const)("elementary jet %s",(source,x,g,h)=>{
    const r=jet(source,{x});close(r.gradient,[g]);closeMatrix(r.hessian!,[[h]]);
  });
  it("reports active nonsmooth branches conservatively, without partial derivatives",()=>{
    for(const [s,b,op] of [["abs(x)",{x:0},"abs"],["sqrt(x)",{x:0},"sqrt"],["asin(x)",{x:1},"asin"],["acos(x)",{x:-1},"acos"],
      ["abs(x^2)",{x:0},"abs"],["x^0.5",{x:0},"power"],["(-2)^x",{x:2},"power"]] as const){
      const r=plan(s,["x"]).differentiate(b,["x"],{order:2});
      expect(r).toMatchObject({status:"undefined",gradient:null,hessian:null,diagnostic:{code:"nondifferentiable",operation:op}});
      expect(r.diagnostic?.instruction).not.toBeNull();
    }
    expect(jet("abs(0)+sqrt(0)+asin(1)",{x:0}).gradient).toEqual([0]);
  });
  it("preserves C01 primal domain/assumption failures and flags nonfinite derivative arithmetic",()=>{
    for(const [s,x,code] of [["1/x",0,"singularity"],["ln(x)",-1,"domain"],["sqrt(x)",-1,"domain"],["tan(x)",Math.PI/2,"singularity"],["x^0",0,"singularity"]] as const){
      const r=plan(s).differentiate({x},["x"]);expect(r).toMatchObject({status:"invalid",diagnostic:{code}});
    }
    const p=compile(ast("x^2"),{assumptions:[{kind:"comparison",symbolId:"x",relation:"gt",value:makeExactInteger("0")}]});
    expect(p.differentiate({x:-2},["x"])).toMatchObject({status:"invalid",diagnostic:{code:"assumption"}});
    expect(plan("sqrt(x)").differentiate({x:1e-300},["x"],{order:2})).toMatchObject({status:"invalid",diagnostic:{code:"non-finite"}});
    expect(plan("sqrt(x)").differentiate({x:1e-300},["x"],{order:1}).status).toBe("value");
    expect(compile(ast("x^2"),{domain:"complex"}).differentiate({x:{re:1,im:2}},["x"]).status).toBe("unsupported");
  });
  it("enforces work, variable, deadline, cancellation, binding and option validation",()=>{
    const p=plan("x+y"),controller=new AbortController();controller.abort();
    expect(p.differentiate({x:1,y:2},["x","y"],{maxWork:1}).status).toBe("limit");
    expect(p.differentiate({x:1,y:2},["x"],{deadlineMs:0}).status).toBe("limit");
    expect(p.differentiate({x:1,y:2},["x"],{signal:controller.signal}).status).toBe("cancelled");
    expect(p.differentiate({x:1,y:2},["x","x"]).status).toBe("invalid");
    expect(p.differentiate({x:1,y:2},["z"]).status).toBe("invalid");
    expect(p.differentiate({x:1},["x"])).toMatchObject({status:"invalid",diagnostic:{code:"missing-binding"}});
    expect(p.differentiate({x:1,y:2},Array(MATHEMATICAL_AD_LIMITS.maxVariables+1).fill("x")).status).toBe("invalid");
    expect(p.differentiate({get x():number{throw Error("getter executed");},y:1},["x"]).diagnostic?.code).toBe("missing-binding");
    expect(differentiateMathematicalNumericExpression(ast("x^2"),{x:2},["x"],{},{order:2}).gradient).toEqual([4]);
  });
});
describe("MK-C05 native Jacobian and reference diagnostics",()=>{
  const sources=["(2+cos(v))*cos(u)","(2+cos(v))*sin(u)","sin(v)"];
  const expressions=sources.map(s=>ast(s,["u","v"])),plans=expressions.map(a=>compile(a));
  it("matches the torus Jacobian against B03 symbolic differentiation at regular points",()=>{
    for(const [u,v] of [[.2,.7],[1.2,2.1],[-1.5,.4]]){
      const bindings={u,v},r=differentiateMathematicalNumericVector(plans,bindings,["u","v"],{order:2});
      expect(r.status).toBe("value");if(r.status!=="value")throw Error(r.diagnostic.message);
      closeMatrix(r.jacobian, [[-(2+Math.cos(v))*Math.sin(u),-Math.sin(v)*Math.cos(u)],
        [(2+Math.cos(v))*Math.cos(u),-Math.sin(v)*Math.sin(u)],[0,Math.cos(v)]]);
      for(let i=0;i<expressions.length;i++){
        const cmp=compareMathematicalADWithSymbolic(expressions[i],bindings,["u","v"]);
        expect(cmp.status).toBe("compared");expect(cmp.maximumAbsoluteDifference).toBeLessThan(1e-10);
        close(r.jacobian[i],cmp.symbolicGradient!);expect(r.hessians![i][0][1]).toBe(r.hessians![i][1][0]);
      }
    }
  });
  it("compares second derivative against B03",()=>{
    const a=ast("x^2*sin(x)",["x"]),context=createMathematicalAssumptions(a,[{kind:"domain",symbolId:"x",domain:"real"}]);
    const d=differentiateMathematicalExpression(a,"x",{context,order:2});
    expect(d.status).toBe("value");const p=compile(d.derivative!);
    const r=compile(a).differentiate({x:1.3},["x"],{order:2});
    expect(r.hessian![0][0]).toBeCloseTo(p.evaluate({x:1.3}).value as number,10);
  });
  it("labels vector failure with component and respects shared work budget",()=>{
    const p=[plan("x^2"),plan("abs(y)")];
    expect(differentiateMathematicalNumericVector(p,{x:1,y:0},["x","y"],{order:2})).toMatchObject({status:"undefined",component:1,jacobian:null,values:null});
    expect(differentiateMathematicalNumericVector(plans,{u:1,v:1},["u","v"],{maxWork:50})).toMatchObject({status:"limit",jacobian:null});
    expect(differentiateMathematicalNumericVector([{} as MathematicalNumericPlan],{},["x"]).status).toBe("invalid");
  });
  it("compares independent centered finite differences for gradient and Hessian",()=>{
    const p=plan("x^2*y+sin(x*y)"),r=verifyMathematicalNumericDerivative(p,{x:.7,y:1.1},["x","y"],{order:2});
    expect(r.status).toBe("compared");expect(r.maximumGradientDifference).toBeLessThan(1e-6);
    expect(r.maximumHessianDifference).toBeLessThan(1e-6);expect(r.evaluations).toBe(9);
    expect(verifyMathematicalNumericDerivative(p,{x:.7,y:1.1},["x","y"],{order:2,maxSamples:8})).toMatchObject({status:"unavailable",reason:"sample-budget",evaluations:0});
    expect(verifyMathematicalNumericDerivative(plan("ln(x)"),{x:1e-8},["x"]).status).toBe("unavailable");
    expect(verifyMathematicalNumericDerivative(plan("abs(x)"),{x:0},["x"])).toMatchObject({status:"unavailable",reason:"automatic-nondifferentiable"});
  });
});
