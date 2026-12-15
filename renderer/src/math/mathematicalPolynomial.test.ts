import {describe,it,expect} from "vitest";
import {createMathematicalPolynomial as create,normalizeMathematicalPolynomial as normalize,
  mathematicalPolynomialFromAst as fromAst,mathematicalPolynomialToAst as toAst,
  addMathematicalPolynomials as add,subtractMathematicalPolynomials as subtract,multiplyMathematicalPolynomials as multiply,
  divideMathematicalPolynomials as divide,gcdMathematicalPolynomials as gcd,powerMathematicalPolynomial as power,
  differentiateMathematicalPolynomial as derivative,MATHEMATICAL_POLYNOMIAL_LIMITS as limits,
  MathematicalPolynomialError,type MathematicalPolynomialDomain,type MathematicalPolynomial} from "../../../packages/core/src/mathematicalPolynomial";
import {makeExactInteger as I,makeExactRational as Q,type MathematicalExactValue} from "../../../packages/core/src/mathematicalExactArithmetic";
import {parseMathematicalExpression} from "../../../packages/core/src/mathematicalParser";
const x={id:"x",name:"x"},y={id:"y",name:"y"};
const term=(exponent:number,coefficient:MathematicalExactValue)=>({exponent,coefficient});
function ast(s:string){const r=parseMathematicalExpression(s,[x,y]);if(!r.ok)throw Error(r.diagnostic.message);return r.ast;}
function poly(s:string,d:MathematicalPolynomialDomain="Q"){
  const r=fromAst(ast(s),"x",d);if(r.status!=="value")throw Error(r.message);return r.polynomial;
}
function error(f:()=>unknown,code:MathematicalPolynomialError["code"]){
  try{f();throw Error("Expected polynomial error");}catch(e){expect(e).toBeInstanceOf(MathematicalPolynomialError);expect(e).toHaveProperty("code",code);}
}
const degree=(p:MathematicalPolynomial)=>p.terms[0]?.exponent??-1;
describe("MK-B04 exact sparse polynomial normalization",()=>{
  it("normalizes duplicate exponents, coefficients, zero terms and ordering",()=>{
    const p=create(x,"Q",[term(0,I("0")),term(2,Q("2","1")),term(1,Q("1","2")),term(2,I("-2")),term(3,I("1")),term(1,Q("1","2"))]);
    expect(p).toEqual({schemaVersion:1,variable:x,domain:"Q",terms:[term(3,I("1")),term(1,I("1"))]});
    expect(normalize(p)).toEqual(p);
    expect(Object.isFrozen(p)).toBe(true);expect(Object.isFrozen(p.variable)).toBe(true);expect(Object.isFrozen(p.terms[0].coefficient)).toBe(true);
    expect(normalize(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
  it("represents the zero polynomial without any terms",()=>{
    expect(poly("x-x").terms).toEqual([]);
    expect(toAst(poly("x-x")).root).toEqual(I("0"));
    expect(poly("0","Z").terms).toEqual([]);
  });
  it("accepts integral rational literals over Z but rejects nonintegral coefficients",()=>{
    expect(create(x,"Z",[term(1,Q("4","2"))]).terms).toEqual([term(1,I("2"))]);
    error(()=>create(x,"Z",[term(1,Q("1","2"))]),"unsupported");
    expect(fromAst(ast("x/2"),"x","Z").status).toBe("unsupported");
    expect(poly("(2*x+4)/2","Z")).toEqual(poly("x+2","Z"));
  });
  it("rejects malformed, noncanonical and accessor-backed input",()=>{
    error(()=>create(x,"Q",[term(-1,I("1"))]),"invalid");
    error(()=>create(x,"Q",[term(0,{kind:"rational",numerator:"2",denominator:"4"})]),"invalid");
    error(()=>create(x,"Q",Array(2)),"invalid");
    error(()=>create(x,"Q",[{exponent:0,get coefficient(){throw Error("accessor executed");}}]),"invalid");
    error(()=>normalize({...poly("x"),extra:1}),"invalid");
    error(()=>create({id:"x",name:"1x"},"Z",[]),"invalid");
  });
  it("detaches input and retains variable identity",()=>{
    const variable={...x},terms=[term(1,I("2"))];const p=create(variable,"Z",terms);
    variable.name="changed";terms.push(term(0,I("4")));expect(p.variable).toEqual(x);expect(p.terms).toEqual([term(1,I("2"))]);
  });
});
describe("MK-B04 AST conversion and exact expansion",()=>{
  it("expands (x+1)^3 exactly",()=>{
    const p=poly("(x+1)^3","Z");
    expect(p.terms).toEqual([term(3,I("1")),term(2,I("3")),term(1,I("3")),term(0,I("1"))]);
    expect(p).toEqual(poly("x^3+3*x^2+3*x+1","Z"));expect(fromAst(toAst(p),"x","Z")).toMatchObject({status:"value",polynomial:p});
  });
  it("round trips exact rational coefficients and removes unused declarations",()=>{
    const p=poly("-x^4+1/3*x^2-5/7");
    expect(p.terms).toEqual([term(4,I("-1")),term(2,Q("1","3")),term(0,Q("-5","7"))]);
    const a=toAst(p);expect(a.symbols).toEqual([x]);expect(fromAst(a,"x","Q")).toMatchObject({status:"value",polynomial:p});
  });
  it.each(["x+y","y*x","pi*x","1.5*x","sin(x)","x^y","x^rational(1,2)","x^-1","x=x","[x]","x/x","0*(1/x)","x^0","(x^2-1)/(x-1)"])("reports unsupported %s instead of guessing",(s)=>{
    const r=fromAst(ast(s),"x","Q");expect(r.status).toBe("unsupported");expect(r.polynomial).toBeNull();
  });
  it.each(["1/0","0^0","x/(x-x)","0*(1/0)"])("reports undefined %s",s=>{
    expect(fromAst(ast(s),"x","Q")).toMatchObject({status:"undefined",polynomial:null});
  });
  it("accepts nonzero constant denominators and powers without holes",()=>{
    expect(poly("(x+1)/(x-x+2)")).toEqual(poly("1/2*x+1/2"));
    expect(poly("2^0")).toEqual(poly("1"));expect(poly("0^2")).toEqual(poly("0"));
  });
  it("preserves exact coefficients beyond IEEE-754 precision",()=>{
    expect(poly("9007199254740993*x+2*x").terms).toEqual([term(1,I("9007199254740995"))]);
  });
  it("rejects unknown selected variables",()=>error(()=>fromAst(ast("x"),"z","Z"),"invalid"));
});
describe("MK-B04 polynomial arithmetic",()=>{
  it("adds, subtracts and multiplies over Z",()=>{
    const p=poly("x+1","Z"),q=poly("x-1","Z");
    expect(add(p,q)).toEqual(poly("2*x","Z"));expect(subtract(p,q)).toEqual(poly("2","Z"));
    expect(multiply(p,q)).toEqual(poly("x^2-1","Z"));expect(power(p,3)).toEqual(poly("(x+1)^3","Z"));
    expect(power(poly("0","Z"),0)).toEqual(poly("1","Z"));
  });
  it("operates over rational coefficients exactly",()=>{
    const p=poly("x/2+1/3"),q=poly("x/2-1/3");
    expect(add(p,q)).toEqual(poly("x"));expect(multiply(p,q)).toEqual(poly("x^2/4-1/9"));
    expect(derivative(poly("x^3/3-2*x^2+1/7"))).toEqual(poly("x^2-4*x"));
    expect(derivative(poly("42","Z"))).toEqual(poly("0","Z"));
  });
  it("rejects variable and coefficient-domain mismatches without implicit arithmetic casts",()=>{
    error(()=>add(poly("x","Z"),poly("x","Q")),"mismatch");
    error(()=>multiply(poly("x"),create(y,"Q",[term(1,I("1"))])),"mismatch");
    error(()=>divide(poly("x"),create({id:"x",name:"z"},"Q",[term(1,I("1"))])),"mismatch");
  });
  it.each([["x^3-2*x+4","x^2+1"],["x^4-1","x-1"],["x+1","x^2+3"],["0","x+1"],["x^2+3*x+2","2"],["x^3/5+x/7+2","x/3-1/2"]])(
    "verifies exact division identity and remainder degree for %s / %s",(a,b)=>{
      const p=poly(a),q=poly(b),r=divide(p,q);
      expect(add(multiply(r.quotient,q),r.remainder)).toEqual(p);
      expect(degree(r.remainder)).toBeLessThan(degree(q));
    });
  it("promotes integers to Q for Euclidean division",()=>{
    const r=divide(poly("x^2+1","Z"),poly("2*x","Z"));
    expect(r.quotient).toEqual(poly("x/2"));expect(r.remainder).toEqual(poly("1"));
    error(()=>divide(poly("x"),poly("0")),"undefined");
  });
  it("computes monic gcd and verifies it divides both polynomials exactly",()=>{
    expect(gcd(poly("x^2-1","Z"),poly("x-1","Z"))).toEqual(poly("x-1"));
    const p=poly("6*(x+1)^2*(x-2)"),q=poly("-4*(x+1)*(x-2)^2");
    const g=gcd(p,q);
    expect(g).toEqual(poly("(x+1)*(x-2)"));expect(divide(p,g).remainder.terms).toEqual([]);expect(divide(q,g).remainder.terms).toEqual([]);
    expect(gcd(p,q)).toEqual(gcd(q,p));expect(gcd(poly("x"),poly("x+1"))).toEqual(poly("1"));
  });
  it("handles zero and constant gcd cases",()=>{
    expect(gcd(poly("0"),poly("0"))).toEqual(poly("0"));
    expect(gcd(poly("0"),poly("-3*x^2+6"))).toEqual(poly("x^2-2"));
    expect(gcd(poly("2","Z"),poly("4","Z"))).toEqual(poly("1"));
  });
  it("preserves ring identities across a deterministic generated corpus",()=>{
    for(let i=-3;i<=3;i++)for(let j=-2;j<=2;j++){
      const p=poly("x^2+"+String(i)+"*x+"+String(j)),q=poly("x+"+String(j)),r=poly("x^2+1");
      expect(multiply(p,add(q,r))).toEqual(add(multiply(p,q),multiply(p,r)));
      expect(derivative(multiply(p,q))).toEqual(add(multiply(derivative(p),q),multiply(p,derivative(q))));
      const division=divide(p,q);expect(add(multiply(division.quotient,q),division.remainder)).toEqual(p);
    }
  });
  it("rejects degree, input term, exponent, coefficient and work overflow atomically",()=>{
    const p=poly("x^127");
    error(()=>multiply(p,poly("x")),"limit");
    error(()=>power(p,2),"limit");
    error(()=>create(x,"Q",Array(limits.maxTerms+1).fill(term(0,I("1")))),"limit");
    expect(fromAst(ast("x^128"),"x","Q")).toMatchObject({status:"limit",polynomial:null});
    expect(fromAst(ast("2^4097"),"x","Q")).toMatchObject({status:"limit",polynomial:null});
    expect(fromAst(ast("10^300"),"x","Q")).toMatchObject({status:"limit",polynomial:null});
    expect(fromAst(ast("(x+1)^10"),"x","Q",{maxWork:2})).toMatchObject({status:"limit",polynomial:null});
    error(()=>gcd(poly("x^3+2*x+1"),poly("x^2+1"),{maxWork:2}),"limit");
    error(()=>add(p,p,{maxWork:0}),"invalid");
    expect(p).toEqual(poly("x^127"));
  });
  it("round trips all supported dense exponents at the configured degree limit",()=>{
    const p=create(x,"Z",Array.from({length:limits.maxTerms},(_,i)=>term(i,I("1"))));
    expect(fromAst(toAst(p),"x","Z")).toMatchObject({status:"value",polynomial:p});
  });
});
