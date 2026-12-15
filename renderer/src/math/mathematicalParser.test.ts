import { describe, expect, it } from "vitest";
import { parseMathematicalExpression, formatMathematicalExpression, formatMathematicalLatex } from "../../../packages/core/src/mathematicalParser";
import { validateMathematicalAst, type MathematicalNode } from "../../../packages/core/src/mathematicalAst";
import { makeExactInteger as I, makeExactRational as Q } from "../../../packages/core/src/mathematicalExactArithmetic";
const symbols=[{id:"s1",name:"x"},{id:"s2",name:"y"}];
const x={kind:"symbol",id:"s1"} as const;
const power=(base:MathematicalNode,exponent:MathematicalNode):MathematicalNode=>({kind:"power",base,exponent});
function parse(source:string) {
  const r=parseMathematicalExpression(source,symbols);
  if(!r.ok) throw Error(JSON.stringify(r.diagnostic));
  return r;
}
describe("MK-A06 portable mathematical parser",()=>{
  it("binds powers above unary minus and permits signed exponents",()=>{
    expect(parse("-x²").ast.root).toEqual({kind:"negate",operand:power(x,I("2"))});
    expect(parse("-x^2").ast.root).toEqual(parse("-x²").ast.root);
    expect(parse("2^-x").ast.root).toEqual(power(I("2"),{kind:"negate",operand:x}));
  });
  it("makes powers right associative; division left associative",()=>{
    expect(parse("2^3^2").ast.root).toEqual(power(I("2"),power(I("3"),I("2"))));
    expect(parse("x/2/3").ast.root).toEqual({kind:"divide",numerator:{kind:"divide",numerator:x,denominator:I("2")},denominator:I("3")});
  });
  it("accepts documented implicit multiplication and standard operators",()=>{
    expect(parse("2x").ast.root).toEqual({kind:"multiply",args:[I("2"),x]});
    expect(parse("3(x+1)").ast).toEqual(parse("3*(x+1)").ast);
    expect(parse("2×sin(x)÷3").ast).toEqual(parse("2*sin(x)/3").ast);
    expect(parse("(x+1)(x-1)").ast).toEqual(parse("(x+1)*(x-1)").ast);
  });
  it("supports equations, nested fractions, and lists",()=>{
    const r=parse("sin(x)/(1/(2+y))=0");
    expect(r.ast.root.kind).toBe("equation");
    expect(parse(formatMathematicalExpression(r.ast)).ast).toEqual(r.ast);
    expect(parse("[x, y, rational(-6,8)]").ast.root).toMatchObject({kind:"list",args:[x,{kind:"symbol",id:"s2"},Q("-3","4")]});
  });
  it("keeps exact large integers and approximate scientific literals distinct",()=>{
    expect(parse("9007199254740993").ast.root).toEqual(I("9007199254740993"));
    expect(parse("1.000e3").ast.root).toEqual({kind:"decimal",value:"1000"});
    expect(parse(".1000e-2").ast.root).toEqual({kind:"decimal",value:"0.001"});
    expect(parse("1/3").ast.root.kind).toBe("divide");
    expect(parse("rational(1,3)").ast.root).toEqual(Q("1","3"));
  });
  it("prints arbitrary portable literals, n-ary structure and reserved symbol names losslessly",()=>{
    const a=validateMathematicalAst({schemaVersion:1,symbols:[{id:"s",name:"sin"}],root:{kind:"add",args:[
      I("-3"),Q("-1","3"),{kind:"decimal",value:"-2"},{kind:"negate",operand:I("3")},{kind:"symbol",id:"s"}]}});
    const result=parseMathematicalExpression(formatMathematicalExpression(a),a.symbols);
    expect(result).toMatchObject({ok:true,ast:a});
  });
  it("round-trips a maximal integral approximate decimal without adding a digit",()=>{
    const a=validateMathematicalAst({schemaVersion:1,symbols,root:{kind:"decimal",value:"9".repeat(256)}});
    expect(parse(formatMathematicalExpression(a)).ast).toEqual(a);
  });
  it("round-trips an AST at the permitted depth",()=>{
    let root:MathematicalNode=x;
    for(let i=0;i<63;i++)root={kind:"negate",operand:root};
    const a=validateMathematicalAst({schemaVersion:1,symbols,root});
    expect(parse(formatMathematicalExpression(a)).ast).toEqual(a);
  });
  it.each(["sin(x)", "2x + 3(y + 1)", "x^y^2", "x/(y/2)", "ln(e)", "log10(100)", "sqrt(x²)", "x=y", "x-(y-2)", "(-x)^2", "1.0", "[]","[x,y]"])("round-trips %s",source=>{
    const a=parse(source).ast;
    expect(parse(formatMathematicalExpression(a)).ast).toEqual(a);
  });
  it("returns source spans by root/child-index path",()=>{
    const r=parse(" 2*x ");
    expect(r.spans).toEqual([{path:"root",span:{start:1,end:4}},{path:"root/0",span:{start:1,end:2}},{path:"root/1",span:{start:3,end:4}}]);
    expect(Object.isFrozen(r.spans)).toBe(true);
  });
  it.each(["alert(x)","x.constructor","x;fetch(x)","sin(x,y)","foo","x=y=1","1.2.3","rational(1,0)","x+","<script>","x[1]","2 3","log(x)"])("rejects unsupported syntax: %s",source=>{
    const r=parseMathematicalExpression(source,symbols);
    expect(r.ok).toBe(false);
    if(!r.ok) {expect(r.diagnostic.span.start).toBeGreaterThanOrEqual(0);expect(r.diagnostic.span.end).toBeLessThanOrEqual(source.length);}
  });
  it("locates unknown symbols precisely",()=>{
    expect(parseMathematicalExpression("x+unknown",symbols)).toMatchObject({ok:false,diagnostic:{code:"scope",span:{start:2,end:9}}});
  });
  it("rejects large source nesting, long digits, exponents, and invalid scope",()=>{
    for(const source of ["(".repeat(150)+"x"+")".repeat(150),"1".repeat(257),"1e9999","x+".repeat(2500)+"x"])
      expect(parseMathematicalExpression(source,symbols)).toMatchObject({ok:false,diagnostic:{code:"limit"}});
    expect(parseMathematicalExpression("x",[{id:"!",name:"x"}])).toMatchObject({ok:false,diagnostic:{code:"scope"}});
  });
  it("exports safe structured LaTeX with explicit logarithm bases and escaped identifiers",()=>{
    expect(formatMathematicalLatex(parse("sqrt(x^2)/log10(100)").ast)).toContain("\\log_{10}");
    expect(formatMathematicalLatex(parse("sqrt(x^2)/log10(100)").ast)).toContain("\\frac{\\sqrt");
    const a=parseMathematicalExpression("x_1",[{id:"s",name:"x_1"}]);
    if(!a.ok)throw Error("parse failed");
    expect(formatMathematicalLatex(a.ast)).toBe("\\mathrm{x\\_1}");
  });
});
