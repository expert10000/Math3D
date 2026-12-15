import {describe,it,expect} from "vitest";
import {factorMathematicalPolynomial as factor,solveMathematicalPolynomial as solve,integrateMathematicalPolynomial as integrate,
  factorMathematicalExpression as factorAst,solveMathematicalEquation as solveAst,integrateMathematicalExpression as integrateAst,
  type MathematicalFactorization,type MathematicalEquationSolution} from "../../../packages/core/src/mathematicalAlgebra";
import {mathematicalPolynomialFromAst as fromAst,createMathematicalPolynomial as create,mathematicalPolynomialToAst as toAst,
  multiplyMathematicalPolynomials as multiply,powerMathematicalPolynomial as power,differentiateMathematicalPolynomial as derivative,
  type MathematicalPolynomial,type MathematicalPolynomialDomain} from "../../../packages/core/src/mathematicalPolynomial";
import {parseMathematicalExpression} from "../../../packages/core/src/mathematicalParser";
import {differentiateMathematicalExpression} from "../../../packages/core/src/mathematicalDifferentiation";
import {createMathematicalAssumptions} from "../../../packages/core/src/mathematicalAssumptions";
import {makeExactInteger as I,makeExactRational as Q,addExact,multiplyExact,compareExact,negateExact,type MathematicalExactValue} from "../../../packages/core/src/mathematicalExactArithmetic";
import type {MathematicalSymbol,MathematicalNode} from "../../../packages/core/src/mathematicalAst";
const x={id:"x",name:"x"},y={id:"y",name:"y"};
function ast(s:string,scope:readonly MathematicalSymbol[]=[x,y]){
  const r=parseMathematicalExpression(s,scope);if(!r.ok)throw Error(r.diagnostic.message);return r.ast;
}
function poly(s:string,domain:MathematicalPolynomialDomain="Q"){
  const r=fromAst(ast(s),"x",domain);if(r.status!=="value")throw Error(r.message);return r.polynomial;
}
function q(p:MathematicalPolynomial){return create(p.variable,"Q",p.terms);}
function reconstruct(r:MathematicalFactorization){
  if(!r.residual)throw Error("Missing factorization residual");
  let p=create(r.source.variable,"Q",[{exponent:0,coefficient:r.unit}]);
  for(const f of r.factors)p=multiply(p,power(f.polynomial,f.multiplicity));
  return multiply(p,q(r.residual));
}
function rationalRoots(r:MathematicalEquationSolution){return r.roots.map(t=>[t.exactRational,t.multiplicity]);}
function evaluateRational(p:MathematicalPolynomial,r:MathematicalExactValue){
  const n=p.terms[0]?.exponent??0;let result:MathematicalExactValue=I("0");
  for(let i=n;i>=0;i--)result=addExact(multiplyExact(result,r),p.terms.find(t=>t.exponent===i)?.coefficient??I("0"));
  return result;
}
// Independent exact verification in Q[s,i], s²=radicand, i²=-1.
// The four basis coefficients correspond to 1,s,i,s*i; never use floating point.
function quadraticResidual(p:MathematicalPolynomial,n:MathematicalNode,radicand:MathematicalExactValue){
  type V=MathematicalExactValue[];
  const scalar=(v:MathematicalExactValue):V=>[v,I("0"),I("0"),I("0")];
  const plus=(a:V,b:V)=>a.map((v,i)=>addExact(v,b[i]));
  const times=(a:V,b:V):V=>{
    const out=scalar(I("0"));
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      let v=multiplyExact(a[i],b[j]);
      if((i&j&1)!==0)v=multiplyExact(v,radicand);
      if((i&j&2)!==0)v=negateExact(v);
      out[i^j]=addExact(out[i^j],v);
    }
    return out;
  };
  function evaluate(n:MathematicalNode):V{
    switch(n.kind){
      case "integer":case "rational":return scalar(n);
      case "negate":return evaluate(n.operand).map(negateExact);
      case "add":return n.args.map(evaluate).reduce(plus,scalar(I("0")));
      case "multiply":return n.args.map(evaluate).reduce(times,scalar(I("1")));
      case "constant":if(n.name==="i")return [I("0"),I("0"),I("1"),I("0")];break;
      case "call":if(n.name==="sqrt"){expect(n.args[0]).toEqual(radicand);return [I("0"),I("1"),I("0"),I("0")];}break;
    }
    throw Error("Unexpected quadratic root expression");
  }
  const r=evaluate(n);let value=scalar(I("0"));
  for(let i=p.terms[0].exponent;i>=0;i--)value=plus(times(value,r),scalar(p.terms.find(t=>t.exponent===i)?.coefficient??I("0")));
  return value;
}
describe("MK-B05 exact polynomial factorization",()=>{
  it("factors x²-1 into linear factors and reconstructs exactly",()=>{
    const r=factor(poly("x^2-1","Z"));expect(r.status).toBe("complete");
    expect(r.factors.map(f=>f.polynomial)).toEqual([poly("x+1"),poly("x-1")]);
    expect(reconstruct(r)).toEqual(q(r.source));expect(r.residual).toEqual(poly("1"));
  });
  it("preserves unit, repeated factors, zero roots and rational roots",()=>{
    const p=poly("-6*x^2*(x-1/2)^3*(x+2)"),r=factor(p);
    expect(r.status).toBe("complete");expect(r.unit).toEqual(I("-6"));expect(reconstruct(r)).toEqual(p);
    expect(r.factors.map(f=>[f.root,f.multiplicity])).toEqual([[I("0"),2],[Q("1","2"),3],[I("-2"),1]]);
  });
  it("proves irreducibility of quadratic and cubic residuals without rational roots",()=>{
    for(const s of ["x^2+1","x^2-2","x^3-2","-4*x^3+8"]){
      const p=poly(s),r=factor(p);expect(r.status).toBe("complete");
      expect(r.factors).toHaveLength(1);expect(r.factors[0].root).toBeNull();
      expect(r.factors[0].polynomial.terms[0].coefficient).toEqual(I("1"));expect(reconstruct(r)).toEqual(p);
    }
  });
  it("does not claim irreducibility of a quartic without rational roots",()=>{
    const p=poly("(x^2+1)*(x^2+2)"),r=factor(p);
    expect(r.status).toBe("partial");expect(r.factors).toEqual([]);expect(r.residual).toEqual(p);expect(reconstruct(r)).toEqual(p);
  });
  it("retains verified factors and residual when higher-degree factorization stops",()=>{
    const p=poly("(x-1)*(x^4+1)"),r=factor(p);
    expect(r.status).toBe("partial");expect(r.factors[0].root).toEqual(I("1"));
    expect(r.residual).toEqual(poly("x^4+1"));expect(reconstruct(r)).toEqual(p);
  });
  it("returns constant unit and rejects zero polynomial factorization",()=>{
    const c=factor(poly("3/7"));expect(c.status).toBe("complete");expect(c.unit).toEqual(Q("3","7"));expect(reconstruct(c)).toEqual(poly("3/7"));
    expect(factor(poly("0"))).toMatchObject({status:"undefined",residual:null});
  });
  it("bounds trial division, candidate search and total work without losing factors",()=>{
    const p=poly("(x-1)*(x^4+1)"),r=factor(p,{maxRootCandidates:1});
    expect(r.status).toBe("partial");expect(r.usage.rootCandidates).toBe(1);expect(reconstruct(r)).toEqual(p);
    const t=factor(poly("x^3+101"),{maxTrialDivisions:1});
    expect(t.status).toBe("limit");expect(t.usage.trialDivisions).toBe(1);expect(reconstruct(t)).toEqual(t.source);
    const w=factor(p,{maxWork:1});expect(w.status).toBe("limit");expect(reconstruct(w)).toEqual(p);
  });
  it("keeps reconstruction exact at every sampled work cutoff, including multiplicity extraction",()=>{
    const p=poly("(x-1)^4*(x+2)*(x^2+1)");
    for(let maxWork=1;maxWork<=400;maxWork+=7){
      const r=factor(p,{maxWork});expect(reconstruct(r)).toEqual(p);
      const repeated=r.factors.find(f=>f.root?.kind==="integer"&&f.root.value==="1");
      if(repeated)expect(repeated.multiplicity).toBe(4);
      expect(r.usage.work).toBeLessThanOrEqual(maxWork);
    }
  });
  it("is deterministic and freezes factor records",()=>{
    const p=poly("x^3-3*x+2"),r=factor(p);
    expect(factor(p)).toEqual(r);expect(Object.isFrozen(r.factors)).toBe(true);expect(Object.isFrozen(r.factors[0])).toBe(true);
    expect(reconstruct(r)).toEqual(p);
  });
});
describe("MK-B05 linear, quadratic and bounded higher-degree equation solving",()=>{
  it("solves x²-5x+6=0 exactly",()=>{
    const r=solveAst(ast("x^2-5*x+6=0"),"x");
    expect(r.status).toBe("complete");if(!r.result)throw Error("Missing solution");
    expect(rationalRoots(r.result)).toEqual([[I("2"),1],[I("3"),1]]);
    for(const root of r.result.roots)expect(compareExact(evaluateRational(r.result.source,root.exactRational!),I("0"))).toBe(0);
  });
  it("normalizes equations with a nonzero right side",()=>{
    const r=solveAst(ast("2*x+1=4"),"x");
    expect(r.status).toBe("complete");expect(r.result?.roots[0].exactRational).toEqual(Q("3","2"));
  });
  it("handles all solutions, no solutions and zero roots",()=>{
    expect(solve(poly("0"))).toMatchObject({status:"all",roots:[],residual:null});
    expect(solve(poly("1"))).toMatchObject({status:"none",roots:[],residual:null});
    expect(rationalRoots(solve(poly("x^2")))).toEqual([[I("0"),2]]);
    expect(rationalRoots(solve(poly("(2*x-3)^2")))).toEqual([[Q("3","2"),2]]);
  });
  it("distinguishes real and complex domains with exact imaginary roots",()=>{
    expect(solve(poly("x^2+1"),{domain:"real"})).toMatchObject({status:"none",roots:[]});
    const r=solve(poly("x^2+1"),{domain:"complex"});expect(r.status).toBe("complete");
    expect(r.roots.map(v=>v.value.root)).toEqual([ast("-i").root,ast("i").root]);
    expect(r.roots.map(v=>v.multiplicity)).toEqual([1,1]);
  });
  it("returns exact radicals instead of floating-point approximations",()=>{
    const r=solve(poly("x^2-2"));expect(r.status).toBe("complete");
    expect(r.roots.map(v=>v.value.root)).toEqual([
      {kind:"negate",operand:{kind:"multiply",args:[Q("1","2"),{kind:"call",name:"sqrt",args:[I("8")]}]}},
      {kind:"multiply",args:[Q("1","2"),{kind:"call",name:"sqrt",args:[I("8")]}]},
    ]);
    expect(r.roots.every(v=>v.exactRational===null)).toBe(true);
    const c=solve(poly("x^2+2*x+3"),{domain:"complex"});expect(c.status).toBe("complete");expect(c.roots).toHaveLength(2);
    expect(JSON.stringify(c.roots)).toContain('"name":"i"');
  });
  it("substitutes exact real and complex radical roots into their source quadratics",()=>{
    for(const [s,d] of [["x^2-2",I("8")],["x^2+2*x+3",I("8")],["-2*x^2+3*x+1",I("17")],["x^2+1",I("1")]] as const){
      const p=poly(s),r=solve(p,{domain:"complex"});expect(r.status).toBe("complete");
      for(const root of r.roots)expect(quadraticResidual(p,root.value.root,d).every(v=>compareExact(v,I("0"))===0)).toBe(true);
    }
  });
  it("handles rational quadratic coefficients, negative leading coefficient and multiplicities",()=>{
    const p=poly("-1/2*x^2+3/2*x-1"),r=solve(p);expect(r.status).toBe("complete");
    expect(new Set(r.roots.map(v=>JSON.stringify(v.exactRational)))).toEqual(new Set([JSON.stringify(I("1")),JSON.stringify(I("2"))]));
    for(const v of r.roots)expect(compareExact(evaluateRational(p,v.exactRational!),I("0"))).toBe(0);
  });
  it("solves higher-degree products with rational roots and quadratic residuals",()=>{
    const p=poly("(x-3)^3*(x+2)*(x^2+1)"),r=solve(p,{domain:"complex"});
    expect(r.status).toBe("complete");expect(r.residual).toBeNull();
    expect(r.roots.reduce((a,t)=>a+t.multiplicity,0)).toBe(6);
    expect(r.roots.find(v=>v.exactRational?.kind==="integer"&&v.exactRational.value==="3")?.multiplicity).toBe(3);
    const real=solve(p);expect(real.status).toBe("complete");expect(real.roots.reduce((a,t)=>a+t.multiplicity,0)).toBe(4);
  });
  it("reports irreducible cubic and unresolved quartic as partial, never no solutions",()=>{
    expect(solve(poly("x^3-2"))).toMatchObject({status:"partial",roots:[],residual:poly("x^3-2")});
    const r=solve(poly("(x-1)^2*(x^4+1)"),{domain:"complex"});
    expect(r.status).toBe("partial");expect(rationalRoots(r)).toEqual([[I("1"),2]]);expect(r.residual).toEqual(poly("x^4+1"));
  });
  it("keeps verified multiplicities under search limits",()=>{
    const r=solve(poly("(x-1)^2*(x^4+1)"),{maxRootCandidates:1});expect(r.status).toBe("partial");
    expect(rationalRoots(r)).toEqual([[I("1"),2]]);expect(r.residual).toEqual(poly("x^4+1"));
  });
  it("verifies roots and multiplicities across a generated rational-root corpus",()=>{
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const p=poly("(x-"+i+")^2*(x-"+j+")*(x+"+i+")"),r=solve(p);
      expect(r.status).toBe("complete");expect(r.roots.reduce((a,v)=>a+v.multiplicity,0)).toBe(4);
      for(const v of r.roots)expect(compareExact(evaluateRational(p,v.exactRational!),I("0"))).toBe(0);
    }
  });
});
describe("MK-B05 exact polynomial integration and AST contracts",()=>{
  it("integrates x³ as x⁴/4+C and verifies the derivative via both B04 and B03",()=>{
    const p=poly("x^3","Z"),r=integrate(p);expect(r.status).toBe("value");
    expect(r.primitive).toEqual(poly("x^4/4"));expect(r.constant).toEqual({id:"integrationConstant",name:"C"});
    expect(derivative(r.primitive)).toEqual(q(p));
    const a=r.expression!,c=createMathematicalAssumptions(a,a.symbols.map(s=>({kind:"domain",symbolId:s.id,domain:"real"})));
    const d=differentiateMathematicalExpression(a,"x",{context:c});
    expect(d.status).toBe("value");expect(fromAst(d.derivative,"x","Q")).toMatchObject({status:"value",polynomial:q(p)});
  });
  it("integrates arbitrary supported rational terms and zero",()=>{
    const p=poly("3*x^4-2*x+1/3"),r=integrate(p);
    expect(r.primitive).toEqual(poly("3/5*x^5-x^2+1/3*x"));expect(derivative(r.primitive)).toEqual(p);
    const z=integrate(poly("0"));expect(z.primitive).toEqual(poly("0"));expect(z.expression?.root).toEqual({kind:"symbol",id:"integrationConstant"});
  });
  it("uses a fresh integration constant and retains source declarations",()=>{
    const scope=[x,{id:"integrationConstant",name:"C"}];
    const r=integrateAst(ast("x",scope),"x");
    expect(r.result?.constant).toEqual({id:"integrationConstant1",name:"C1"});
    expect(r.result?.expression?.symbols).toContainEqual(scope[1]);
    expect(()=>integrateAst(ast("x",scope),"x",{constant:{id:"z",name:"C"}})).toThrow(/conflicts/);
    const specified=integrate(poly("1"),{constant:{id:"c",name:"K"}});expect(specified.constant).toEqual({id:"c",name:"K"});
  });
  it("does not erase source-domain restrictions on conversion",()=>{
    for(const s of ["x/x","sin(x)","x+y","x^0","x^(-1)"]){
      expect(factorAst(ast(s),"x")).toMatchObject({status:"unsupported",result:null});
      expect(solveAst(ast(s+"=0"),"x")).toMatchObject({status:"unsupported",result:null});
      expect(integrateAst(ast(s),"x")).toMatchObject({status:"unsupported",result:null});
    }
    expect(solveAst(ast("1/0=0"),"x")).toMatchObject({status:"undefined",result:null});
  });
  it("enforces antiderivative degree and shared conversion/work limits",()=>{
    expect(integrate(poly("x^127"))).toMatchObject({status:"limit",primitive:null,expression:null});
    expect(integrate(poly("x^2"),{maxWork:1})).toMatchObject({status:"limit",expression:null});
    expect(integrateAst(ast("x^3+2*x"),"x",{maxWork:1})).toMatchObject({status:"limit",result:null});
    expect(()=>solve(poly("x"),{domain:"bad" as "real"})).toThrow(/domain/);
    expect(()=>factor(poly("x"),{maxTrialDivisions:0})).toThrow(/limit/);
  });
  it("retains exact polynomial AST source and result provenance",()=>{
    const source=ast("(x+1)^3"),r=factorAst(source,"x");expect(r.source).toEqual(source);
    expect(r.result?.status).toBe("complete");expect(r.result?.factors[0].multiplicity).toBe(3);
    expect(toAst(reconstruct(r.result!))).toEqual(toAst(poly("(x+1)^3")));
  });
});
