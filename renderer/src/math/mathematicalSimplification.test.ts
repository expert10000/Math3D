import {describe,expect,it} from "vitest";
import {simplifyMathematicalExpression as simplify,substituteMathematicalExpression as substitute,
  NATIVE_MATHEMATICAL_SYMBOLIC_CAPABILITIES,substituteAndSimplifyMathematicalExpression} from "../../../packages/core/src/mathematicalSimplification";
import {rewriteMathematicalExpression as rewrite} from "../../../packages/core/src/mathematicalRewriting";
import {parseMathematicalExpression,formatMathematicalExpression} from "../../../packages/core/src/mathematicalParser";
import {createMathematicalAssumptions as context} from "../../../packages/core/src/mathematicalAssumptions";
import {makeExactInteger as I,makeExactRational as Q} from "../../../packages/core/src/mathematicalExactArithmetic";
import type {MathematicalAst,MathematicalNode,MathematicalSymbol} from "../../../packages/core/src/mathematicalAst";
const symbols=[{id:"x",name:"x"},{id:"y",name:"y"}];
const x={kind:"symbol",id:"x"} as const;
const y={kind:"symbol",id:"y"} as const;
const domain=(symbolId="x",d="real")=>({kind:"domain",symbolId,domain:d});
const p=(relation:string,value="0",symbolId="x")=>({kind:"comparison",symbolId,relation,value:I(value)});
function parse(s:string,scope:readonly MathematicalSymbol[]=symbols):MathematicalAst{
  const result=parseMathematicalExpression(s,scope);
  if(!result.ok)throw Error(result.diagnostic.message);
  return result.ast;
}
function apply(s:string,assumptions:unknown[]=[]){
  const a=parse(s);return simplify(a,{context:context(a,assumptions)});
}
const bind=(symbolId:string,expression:MathematicalAst)=>({symbolId,expression});
describe("MK-B02 exact native symbolic simplification",()=>{
  it.each([
    ["2+3",I("5")],["2*3",I("6")],["-(-2)",I("2")],["2^10",I("1024")],
    ["6/8",Q("3","4")],["-6/8",Q("-3","4")],["2^-3",Q("1","8")],["1/3+1/6",Q("1","2")],
    ["(2/3)/(4/9)",Q("3","2")],["6/3",I("2")],["rational(10,1)",I("10")],["abs(-5)",I("5")],
    ["9007199254740993+1",I("9007199254740994")],["(2+3)^2",I("25")],
  ])("folds %s exactly",(source,expected)=>{
    const r=apply(source);expect(r.status).toBe("fixed-point");expect(r.expression.root).toEqual(expected);
    expect(r.steps.length).toBeGreaterThan(0);
    expect(simplify(r.expression,{context:r.context}).steps).toEqual([]);
  });
  it("uses B01 traversal and trace with explicit exact-rule opt-in",()=>{
    const a=parse("2+3");
    expect(rewrite(a).steps).toEqual([]);
    const r=simplify(a);
    expect(r.steps[0]).toMatchObject({ruleId:"exact-add",path:[],before:a.root,after:I("5")});
    expect(Object.isFrozen(r.steps)).toBe(true);
    expect(NATIVE_MATHEMATICAL_SYMBOLIC_CAPABILITIES.simplify).toBe("bounded-exact-v1");
  });
  it.each(["1/0","0^0","0^-1","2^4097","10^300","2.0+3","2^0.5","0*(1/0)","0*ln(0)"])("leaves unresolved %s without approximation",source=>{
    const a=parse(source),r=simplify(a);
    // Folding the negative exact exponent is allowed; the singular power itself is unchanged.
    expect(r.expression.root).toEqual(source==="0^-1"?{kind:"power",base:I("0"),exponent:I("-1")}:a.root);
  });
  it("collects exact scalar like terms with proven domain, retaining untyped terms",()=>{
    const r=apply("2x+3x",[domain()]);
    expect(r.expression.root).toEqual(parse("5x").root);
    expect(r.steps.some(s=>s.ruleId==="collect-like-symbol-terms")).toBe(true);
    expect(apply("2x+3x").steps).toEqual([]);
    expect(apply("2x+3y",[domain(),domain("y")]).expression.root).toEqual(parse("2x+3y").root);
    expect(apply("2.0*x+3*x",[domain()]).expression.root).toEqual(parse("2.0*x+3*x").root);
  });
  it("collects signed and rational coefficients, including total cancellation of a defined symbol",()=>{
    expect(apply("x-x",[domain()]).expression.root).toEqual(I("0"));
    expect(apply("rational(1,2)*x+rational(1,3)*x",[domain()]).expression.root).toEqual({kind:"multiply",args:[Q("5","6"),x]});
    expect(apply("2x-3x",[domain()]).expression.root).toEqual({kind:"multiply",args:[I("-1"),x]});
    expect(apply("(1/0)-(1/0)").expression.root).toEqual(parse("(1/0)-(1/0)").root);
  });
  it("flattens associative scalar structures without reordering or flattening unknown shapes",()=>{
    const r=apply("(x+y)+2",[domain(),domain("y")]);
    expect(r.expression.root).toEqual({kind:"add",args:[x,y,I("2")]});
    expect(r.steps.some(s=>s.ruleId==="flatten-add")).toBe(true);
    expect(apply("x*(y*2)",[domain(),domain("y")]).expression.root).toEqual({kind:"multiply",args:[x,y,I("2")]});
    expect(apply("(x+y)+2").steps).toEqual([]);
    expect(apply("([x,y]+[x,y])+[x,y]",[domain(),domain("y")]).steps).toEqual([]);
  });
  it("combines constants without eliminating undefined factors",()=>{
    expect(apply("2+x+3",[domain()]).expression.root).toEqual({kind:"add",args:[I("5"),x]});
    expect(apply("2*0*(1/0)").expression.root).toEqual({kind:"multiply",args:[I("0"),parse("1/0").root]});
    expect(apply("add(x,y,0)",[domain(),domain("y")]).expression.root).toEqual({kind:"add",args:[x,y]});
  });
  it("normalizes exact symbolic coefficients and cancels common factors only when proven nonzero",()=>{
    expect(apply("(2*x)/4",[domain()]).expression.root).toEqual({kind:"multiply",args:[Q("1","2"),x]});
    const s="(2*x)/(4*x)";
    expect(apply(s,[domain()]).expression.root).toEqual(parse(s).root);
    const r=apply(s,[domain(),p("neq")]);
    expect(r.expression.root).toEqual(Q("1","2"));
    expect(r.steps.at(-1)?.conditions).toContainEqual({predicate:{kind:"comparison",symbolId:"x",relation:"neq",value:I("0")},role:"source-domain",truth:"true"});
  });
  it("preserves original x != 1 condition after difference-of-squares cancellation",()=>{
    const s="(x^2-1)/(x-1)";
    const unknown=apply(s,[domain()]);
    expect(unknown.expression.root.kind).toBe("divide");
    expect(unknown.conditionalCandidate?.status).toBe("conditional");
    expect(unknown.conditionalCandidate?.conditions).toContainEqual({predicate:{kind:"comparison",symbolId:"x",relation:"neq",value:I("1")},role:"source-domain",truth:"unknown"});
    const r=apply(s,[domain(),p("gt","1")]);
    expect(r.expression.root).toEqual(parse("x+1").root);
    expect(r.steps.flatMap(s=>s.conditions)).toContainEqual({predicate:{kind:"comparison",symbolId:"x",relation:"neq",value:I("1")},role:"source-domain",truth:"true"});
    expect(r.source).toEqual(parse(s));
    const excluded=substitute(r.source,[bind("x",parse("1",[]))]);
    expect(simplify(excluded.expression).expression.root).toEqual({kind:"divide",numerator:I("0"),denominator:I("0")});
  });
  it("applies selected trigonometric identity only to a supported defined real argument",()=>{
    for(const s of ["sin(x)^2+cos(x)^2","cos(x)^2+sin(x)^2"])
      expect(apply(s,[domain()]).expression.root).toEqual(I("1"));
    expect(apply("sin(2)^2+cos(2)^2").expression.root).toEqual(I("1"));
    expect(apply("sin(x)^2+cos(x)^2").steps).toEqual([]);
    expect(apply("sin(x)^2+cos(y)^2",[domain(),domain("y")]).steps).toEqual([]);
    expect(apply("sin(1/0)^2+cos(1/0)^2").steps).toEqual([]);
    expect(apply("ln(x^2)",[domain("x","complex")]).steps).toEqual([]);
  });
  it("retains budget stopping statuses and exact intermediate states",()=>{
    const r=simplify(parse("(2+3)^2"),{budget:{maxSteps:1}});
    expect(r.status).toBe("step-limit");
    expect(r.expression.root).toEqual({kind:"power",base:I("5"),exponent:I("2")});
    expect(simplify(parse("2+3"),{budget:{maxWork:1}}).status).toBe("work-limit");
  });
});
describe("MK-B02 simultaneous free-symbol substitution",()=>{
  it("substitutes x=3 in x²+1 and simplifies to exact 10",()=>{
    const source=parse("x^2+1");
    const result=substitute(source,[bind("x",parse("3",[]))]);
    expect(result.replacedOccurrences).toBe(1);
    expect(result.source).toEqual(source);
    expect(simplify(result.expression).expression.root).toEqual(I("10"));
    expect(substituteAndSimplifyMathematicalExpression(source,[bind("x",parse("3",[]))]).simplification.expression.root).toEqual(I("10"));
    expect(Object.isFrozen(result.bindings)).toBe(true);
  });
  it("swaps symbols simultaneously, never replacing within replacement subtrees",()=>{
    const a=parse("x+y");
    const r=substitute(a,[bind("x",parse("y")),bind("y",parse("x"))]);
    expect(r.expression.root).toEqual({kind:"add",args:[y,x]});
    expect(r.replacedOccurrences).toBe(2);
    expect(substitute(a,[bind("y",parse("x")),bind("x",parse("y"))])).toEqual(r);
  });
  it("merges new free declarations but rejects conflicting IDs or display names",()=>{
    const z=[{id:"s3",name:"z"}];
    const r=substitute(parse("x+y"),[bind("x",parse("z^2",z))]);
    expect(r.expression.symbols).toContainEqual(z[0]);
    expect(formatMathematicalExpression(r.expression)).toBe("((z^2)+y)");
    expect(()=>substitute(parse("x+y"),[bind("x",parse("x",[{id:"other",name:"x"}]))])).toThrow(/Conflicting/);
    expect(()=>substitute(parse("x+y"),[bind("x",parse("other",[{id:"x",name:"other"}]))])).toThrow(/Conflicting/);
  });
  it("substitutes inside lists, equations, calls and repeated occurrences",()=>{
    const r=substitute(parse("[x=x,sin(x),y/x]"),[bind("x",parse("2",[]))]);
    expect(r.replacedOccurrences).toBe(4);
    expect(r.expression.root).toEqual(parse("[2=2,sin(2),y/2]").root);
  });
  it("rejects unknown or duplicate targets, getter data and invalid inputs",()=>{
    const a=parse("x");
    expect(()=>substitute(a,[bind("z",parse("2",[]))])).toThrow(/Unknown/);
    expect(()=>substitute(a,[bind("x",parse("2",[])),bind("x",parse("3",[]))])).toThrow(/duplicate/);
    expect(()=>substitute(a,[{symbolId:"x",get expression(){throw Error("getter executed");}}])).toThrow(/data field/);
    expect(()=>substitute(simplify(a),[])).toThrow();
  });
  it("rejects output growth beyond A02 depth without a partial result",()=>{
    let root:MathematicalNode=x;
    for(let i=0;i<63;i++)root={kind:"negate",operand:root};
    expect(()=>substitute({schemaVersion:1,symbols,root},[bind("x",parse("y+1"))])).toThrow(/depth or node budget/);
  });
});
