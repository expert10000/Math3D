import {describe,it,expect} from "vitest";
import {checkMathematicalCertificate as check, quotientCertificate, createAlgebraicReal,
  makeExactInteger as I} from "@math3d/core";
import {rationalStudy} from "../kernel/rationalStudy";

describe("MK-N06 independent certificates",()=>{
  const f=rationalStudy("(2*x^2-2)/(2*x-2)");
  const claim={kind:"quotient" as const,source:f.source,variableId:"x"};
  const proof=quotientCertificate(f);
  it("binds the witness, variable, reduced coefficients and original exclusions",()=>{
    expect(check(claim,proof)).toBe("verified");
    expect(check({...claim,variableId:"y"},proof)).not.toBe("verified");
    for(const change of [{exclusion:f.denominator},{numerator:f.denominator},
      {trace:[f.trace[0],{...f.trace[1],scale:I("1")}]},{trace:[{...f.trace[0],gcd:f.denominator},f.trace[1]]},
      {trace:[...f.trace,f.trace[0]]}]) expect(check(claim,{...proof,...change})).toBe("rejected");
    const {exclusion,...missing}=f;
    expect(check(claim,{...missing,kind:"quotient"})).toBe("rejected");
  });
  it("checks a signed isolating interval and refuses a swapped root",()=>{
    const polynomial=rationalStudy("x^2-2").numerator,lower=I("1"),upper=I("2");
    const q={kind:"isolation" as const,polynomial,lower,upper};
    const p={kind:q.kind,version:1,root:createAlgebraicReal(polynomial,lower,upper)};
    expect(check(q,p)).toBe("verified");
    expect(check(q,{...p,root:createAlgebraicReal(polynomial,I("-2"),I("-1"))})).toBe("rejected");
  });
  it("bounds unsupported, deep, wide and oversized data without invoking accessors",()=>{
    for(const raw of [{version:2},Array(2000).fill([1,2,3,4,5]),"λ".repeat(70000),
      Array.from({length:80}).reduce<unknown>(a=>[a],0)]) expect(check(claim,raw)).toBe("inconclusive");
    let touched=false;
    expect(check(claim,{get version(){touched=true;return 1;}})).toBe("rejected");
    expect(touched).toBe(false);
  });
});
