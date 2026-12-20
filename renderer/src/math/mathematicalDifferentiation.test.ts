import {describe,expect,it} from "vitest";
import {differentiateMathematicalExpression as differentiate, partialDerivativeMathematicalExpression as partial,
  gradientMathematicalExpression as gradient,MATHEMATICAL_DIFFERENTIATION_LIMITS} from "../../../packages/core/src/mathematicalDifferentiation";
import {parseMathematicalExpression,formatMathematicalExpression} from "../../../packages/core/src/mathematicalParser";
import {simplifyMathematicalExpression as simplify} from "../../../packages/core/src/mathematicalSimplification";
import {createMathematicalAssumptions as context} from "../../../packages/core/src/mathematicalAssumptions";
import {makeExactInteger as I} from "../../../packages/core/src/mathematicalExactArithmetic";
import type {MathematicalAst,MathematicalNode} from "../../../packages/core/src/mathematicalAst";
const symbols=[{id:"x",name:"x"},{id:"y",name:"y"}];
const x={kind:"symbol",id:"x"} as const;
const domain=(symbolId="x",d="real")=>({kind:"domain",symbolId,domain:d});
const p=(relation:string,value="0",symbolId="x")=>({kind:"comparison",symbolId,relation,value:I(value)});
function parse(s:string):MathematicalAst{
  const result=parseMathematicalExpression(s,symbols);
  if(!result.ok)throw Error(result.diagnostic.message);
  return result.ast;
}
function apply(source:string,assumptions:unknown[]=[domain()],variable="x",order=1){
  const a=parse(source);return differentiate(a,variable,{context:context(a,assumptions),order});
}
function expected(source:string,assumptions:unknown[]=[domain()]){
  const a=parse(source);return simplify(a,{context:context(a,assumptions)}).expression.root;
}
describe("MK-B03 bounded real symbolic derivatives",()=>{
  it("differentiates constants, independent symbols and the selected variable",()=>{
    for(const s of ["7","rational(1,2)","pi","e","1.5"])expect(apply(s).derivative?.root).toEqual(I("0"));
    expect(apply("y",[domain(),domain("y")]).derivative?.root).toEqual(I("0"));
    expect(apply("x").derivative?.root).toEqual(I("1"));
    expect(apply("x+y",[domain(),domain("y")]).derivative?.root).toEqual(I("1"));
  });
  it("implements the product rule for x² sin(x) with deterministic provenance",()=>{
    const r=apply("x^2*sin(x)");
    expect(r.status).toBe("value");
    expect(r.derivative?.root).toEqual(expected("2*x*sin(x)+x^2*cos(x)"));
    expect(r.rules.map(r=>r.ruleId)).toContain("product");
    expect(r.rules.map(r=>r.ruleId)).toContain("chain-sin");
    expect(r.rules.map(r=>r.ruleId)).toContain("integer-power");
    expect(r.stages).toHaveLength(1);
    expect(Object.isFrozen(r.rules)).toBe(true);
    expect(Object.isFrozen(r.stages[0])).toBe(true);
    expect(apply("x^2*sin(x)")).toEqual(r);
  });
  it("implements quotient rule with original nonzero constraint retained",()=>{
    const s="sin(x)/x",r=apply(s,[domain(),p("neq")]);
    expect(r.status).toBe("value");
    expect(r.derivative?.root).toEqual(expected("(cos(x)*x-sin(x))/x^2",[domain(),p("neq")]));
    expect(r.conditions).toContainEqual({requirement:"nonzero",expression:x,truth:"true",role:"source-domain",order:1,path:[1]});
    const unknown=apply(s);
    expect(unknown.status).toBe("conditional");
    expect(unknown.conditions).toContainEqual({requirement:"nonzero",expression:x,truth:"unknown",role:"source-domain",order:1,path:[1]});
    expect(apply(s,[p("eq")]).status).toBe("undefined");
  });
  it("supports n-ary sums/products and chain rules",()=>{
    expect(apply("add(x^2,x,7)").derivative?.root).toEqual(expected("2*x+1"));
    expect(apply("multiply(x,x,x)").derivative?.root).toEqual(expected("x*x+x*x+x*x"));
    expect(apply("sin(x^2)").derivative?.root).toEqual(expected("cos(x^2)*2*x"));
    expect(apply("-(x^3)").derivative?.root).toEqual(expected("-(3*x^2)"));
  });
  it.each([
    ["sin(x)","cos(x)"],["cos(x)","-sin(x)"],["sinh(x)","cosh(x)"],["cosh(x)","sinh(x)"],
    ["exp(x)","exp(x)"],["tan(x)","1/cos(x)^2"],["tanh(x)","1/cosh(x)^2"],
    ["atan(x)","1/(1+x^2)"],["ln(x)","1/x"],["log2(x)","1/(x*ln(2))"],
    ["log10(x)","1/(x*ln(10))"],["sqrt(x)","1/(2*sqrt(x))"],
    ["asin(x)","1/sqrt(1-x^2)"],["acos(x)","-(1/sqrt(1-x^2))"],
  ])("differentiates elementary function %s",(s,target)=>{
    const r=apply(s);
    expect(r.derivative?.root).toEqual(expected(target));
    expect(["value","conditional"]).toContain(r.status);
  });
  it("differentiates signed integer powers with correct original domain",()=>{
    const negative=apply("x^-2",[domain(),p("neq")]);
    expect(negative.derivative?.root).toEqual(expected("integer(-2)*x^integer(-3)",[domain(),p("neq")]));
    expect(negative.status).toBe("value");
    expect(negative.conditions.some(c=>c.requirement==="nonzero"&&c.truth==="true")).toBe(true);
    expect(apply("x^0",[domain()]).derivative?.root).toEqual(I("0"));
    expect(apply("x^0",[domain()]).status).toBe("conditional");
    expect(apply("x^0",[p("eq")]).status).toBe("undefined");
  });
  it("returns conditional real semantics rather than silently asserting unknown domains",()=>{
    const r=apply("x^2",[]);
    expect(r.status).toBe("conditional");
    expect(r.conditions.some(c=>c.requirement==="real"&&c.truth==="unknown")).toBe(true);
    expect(r.derivative?.root).toEqual(parse("2*x").root);
    expect(apply("sin(x)",[domain("x","complex")]).status).toBe("conditional");
  });
  it("reports direct absolute-value cusp, and supports both sign branches",()=>{
    const a=apply("abs(x)",[p("eq")]);
    expect(a.status).toBe("nondifferentiable");expect(a.derivative).toBeNull();
    expect(a.diagnostics[0].code).toBe("nondifferentiable");
    expect(apply("abs(x)",[p("gt")]).derivative?.root).toEqual(I("1"));
    expect(apply("abs(x)",[p("lt")]).derivative?.root).toEqual(I("-1"));
    const nonzero=apply("abs(x)",[domain(),p("neq")]);
    expect(nonzero.status).toBe("value");
    expect(nonzero.derivative?.root).toEqual(parse("x/abs(x)").root);
    expect(apply("abs(x)").status).toBe("conditional");
  });
  it("does not falsely classify a compound expression containing a cusp as nondifferentiable",()=>{
    const r=apply("abs(x)^2",[p("eq")]);
    expect(r.status).toBe("unresolved");expect(r.derivative).toBeNull();
    expect(apply("abs(y)",[domain(),p("eq","0","y")]).derivative?.root).toEqual(I("0"));
  });
  it("distinguishes source domains from derivative boundaries",()=>{
    expect(apply("sqrt(x)",[p("lt")]).status).toBe("undefined");
    expect(apply("sqrt(x)",[p("eq")]).status).toBe("unresolved");
    expect(apply("sqrt(x)",[p("gt")]).status).toBe("value");
    expect(apply("ln(x)",[p("eq")]).status).toBe("undefined");
    expect(apply("asin(x)",[p("eq","1")]).status).toBe("unresolved");
    expect(apply("asin(x)",[p("eq","2")]).status).toBe("undefined");
    expect(apply("asin(x)",[p("eq")]).status).toBe("value");
    expect(apply("tan(x)").conditions).toContainEqual({requirement:"nonzero",expression:parse("cos(x)").root,truth:"unknown",role:"source-domain",order:1,path:[0]});
  });
  it("retains domain of an independent partial expression even when the derivative is zero",()=>{
    const a=apply("1/y",[domain(),domain("y")]);
    expect(a.status).toBe("conditional");expect(a.derivative?.root).toEqual(I("0"));
    expect(a.conditions.some(c=>c.requirement==="nonzero"&&c.expression.kind==="symbol"&&c.expression.id==="y")).toBe(true);
    expect(apply("1/y",[domain(),p("eq","0","y")]).status).toBe("undefined");
    expect(apply("1/0").status).toBe("undefined");
    expect(apply("ln(-1)").status).toBe("undefined");
    expect(apply("0*(1/0)").status).toBe("undefined");
  });
  it("preserves excluded points when derivative simplifies to a constant",()=>{
    const r=apply("x/x",[domain()]);
    expect(r.status).toBe("conditional");
    expect(r.conditions.some(c=>c.requirement==="nonzero"&&c.role==="source-domain")).toBe(true);
    expect(r.source).toEqual(parse("x/x"));
  });
  it("explicitly reports unsupported powers, non-scalar nodes and imaginary constants",()=>{
    for(const s of ["x^y","x^0.5","[x,y]","x=y","i*x"]){
      const r=apply(s,[domain(),domain("y")]);
      expect(r.status).toBe("unsupported");expect(r.derivative).toBeNull();expect(r.diagnostics[0].code).toBe("unsupported-node");
    }
  });
  it("supports partial derivatives and ordered gradient of x²y + sin(xy)",()=>{
    const a=parse("x^2*y+sin(x*y)"),c=context(a,[domain(),domain("y")]);
    const g=gradient(a,["x","y"],{context:c});
    expect(g.map(r=>r.status)).toEqual(["value","value"]);
    expect(g[0].derivative?.root).toEqual(expected("2*x*y+cos(x*y)*y",[domain(),domain("y")]));
    expect(g[1].derivative?.root).toEqual(expected("x^2+cos(x*y)*x",[domain(),domain("y")]));
    expect(partial(a,"y",{context:c})).toEqual(g[1]);
  });
  it("supports higher derivatives under a single work budget and retains original conditions",()=>{
    const r=apply("x^4",[domain()],"x",4);
    expect(r.status).toBe("value");
    expect(r.completedOrder).toBe(4);
    expect(r.derivative?.root).toEqual(I("24"));
    expect(r.stages.map(s=>s.order)).toEqual([1,2,3,4]);
    const zeroPower=apply("x^0",[domain()],"x",2);
    expect(zeroPower.status).toBe("conditional");
    expect(zeroPower.derivative?.root).toEqual(I("0"));
    expect(zeroPower.conditions.some(c=>c.role==="source-domain"&&c.requirement==="nonzero"&&c.order===1)).toBe(true);
  });
  it("supports the unsimplified output option",()=>{
    const a=parse("x^3"),r=differentiate(a,"x",{context:context(a,[domain()]),simplify:false});
    expect(r.stages[0].simplification).toBeUndefined();
    expect(formatMathematicalExpression(r.derivative!)).toBe("(3*(x^2))");
  });
  it("bounds work, AST growth and trace; never returns an incomplete requested derivative",()=>{
    const a=parse("x^3+sin(x)");
    for(const opts of [{maxWork:1},{maxTraceChars:1}]){
      const r=differentiate(a,"x",opts);
      expect(r.status).toBe("limit");expect(r.derivative).toBeNull();
    }
    const many={schemaVersion:1,symbols,root:{kind:"multiply",args:Array(128).fill(x)}};
    expect(differentiate(many,"x",{context:context(many,[domain()]),maxWork:200000}).status).toBe("limit");
    expect(()=>differentiate(a,"x",{order:MATHEMATICAL_DIFFERENTIATION_LIMITS.maxOrder+1})).toThrow(/order/);
    expect(()=>differentiate(a,"x",{maxTraceChars:0})).toThrow(/trace limit/);
    expect(()=>differentiate(a,"z")).toThrow(/Unknown/);
    expect(()=>gradient(a,["x","x"])).toThrow(/gradient/);
    expect(()=>gradient(a,Array(1))).toThrow(/gradient/);
  });
  it("rejects foreign assumption scopes and freezes generated guard fragments",()=>{
    const a=parse("tan(x)");
    expect(()=>differentiate(a,"x",{context:context({...a,symbols:[{id:"x",name:"other"},{id:"y",name:"y"}]})})).toThrow(/different symbol table/);
    const r=apply("tan(x)");
    expect(r.conditions.every(c=>Object.isFrozen(c)&&Object.isFrozen(c.expression)&&Object.isFrozen(c.path))).toBe(true);
    expect(r.source).toEqual(a);
  });
});

it("GC-07 reports numerical-only functions before symbolic constant folding",()=>{
  for(const source of ["floor(x)","sinc(x)","sign(x)","asinh(x)","acosh(x)","x+acosh(0)"]){
    const result=apply(source);
    expect(result.status,source).toBe("unsupported");
    expect(result.derivative).toBeNull();
    expect(result.diagnostics[0].code).toBe("unsupported-node");
  }
});
