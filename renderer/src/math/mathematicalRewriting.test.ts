import {describe,expect,it} from "vitest";
import {createMathematicalRuleRegistry as registry, rewriteMathematicalExpression as rewrite,
  mathematicalStructuralNormalForm, NATIVE_MATHEMATICAL_RULES, MATHEMATICAL_REWRITE_LIMITS,
  type MathematicalRewritePattern, type MathematicalRewriteRule} from "../../../packages/core/src/mathematicalRewriting";
import {parseMathematicalExpression,formatMathematicalExpression} from "../../../packages/core/src/mathematicalParser";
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
function apply(s:string,assumptions:unknown[]=[]){
  const a=parse(s);return rewrite(a,{context:context(a,assumptions)});
}
const literal=(n:string):MathematicalRewritePattern=>({kind:"literal",node:I(n)});
const capture=(name="x"):MathematicalRewritePattern=>({kind:"capture",name});
const rule=(id:string,pattern:MathematicalRewritePattern,replacement:MathematicalRewritePattern):MathematicalRewriteRule=>
  ({id,description:id,pattern,replacement,guards:[]});
describe("MK-B01 native rewrite rules",()=>{
  it("uses bottom-up deterministic order with immutable trace and stable symbol IDs",()=>{
    const a=parse("(x+0)*1"), c=context(a,[domain()]);
    const r=rewrite(a,{context:c});
    expect(r.status).toBe("fixed-point");expect(r.expression.root).toEqual(x);
    expect(r.steps.map(s=>[s.ruleId,s.path])).toEqual([["add-zero-right",[0]],["multiply-one-right",[]]]);
    expect(r.steps[0].before).toEqual(parse("x+0").root);
    expect(r.steps[0].after).toEqual(x);
    expect(r.steps[0].conditions).toContainEqual({predicate:{kind:"domain",symbolId:"x",domain:"complex"},role:"required-assumption",truth:"true"});
    expect(r.source).toEqual(a);expect(r.expression.symbols).toEqual(a.symbols);
    expect(Object.isFrozen(r.steps)).toBe(true);expect(Object.isFrozen(r.steps[0].path)).toBe(true);
    expect(Object.isFrozen(r.steps[0].conditions[0].predicate)).toBe(true);
    expect(rewrite(a,{context:c})).toEqual(r);
    expect(rewrite(r.expression,{context:c}).steps).toEqual([]);
  });
  it.each(["0+x","x+0","1*x","x*1","x/1","x^1","-(-x)"])("removes safe scalar identity %s",s=>{
    expect(apply(s,[domain()]).expression.root).toEqual(x);
    expect(apply(s).steps).toEqual([]);
  });
  it("uses structural normal form without algebraic changes",()=>{
    const a=parse("x+0");
    expect(mathematicalStructuralNormalForm(a)).not.toBe(mathematicalStructuralNormalForm(parse("x")));
    expect(mathematicalStructuralNormalForm(parse(" x + 0 "))).toBe(mathematicalStructuralNormalForm(a));
    expect(mathematicalStructuralNormalForm(parse("0+x"))).not.toBe(mathematicalStructuralNormalForm(a));
  });
  it("does not claim a list or equation is a scalar",()=>{
    for(const s of ["[1,2]+0","(x=y)*1"])expect(apply(s,[domain(),domain("y")]).steps).toEqual([]);
  });
  it("preserves undefinedness and approximate identities",()=>{
    for(const s of ["0*(1/0)","0*ln(0)","(1/0)^(0)","x+0.0","x*1.0"])
      expect(apply(s,[domain()]).steps).toEqual([]);
    expect(apply("(1/0)+0").expression.root).toEqual(parse("1/0").root);
  });
  it("only cancels equal symbols when nonzero and scalar membership are proven",()=>{
    for(const assumptions of [[],[domain()],[p("neq")],[p("eq")]])expect(apply("x/x",assumptions).steps).toEqual([]);
    const r=apply("x/x",[domain(),p("neq")]);
    expect(r.expression.root).toEqual(I("1"));
    expect(r.steps[0].conditions).toContainEqual({predicate:{kind:"comparison",symbolId:"x",relation:"neq",value:I("0")},role:"source-domain",truth:"true"});
    expect(apply("x/y",[domain(),domain("y"),p("neq"),p("neq","0","y")]).steps).toEqual([]);
    expect(apply("x^0",[domain(),p("neq")]).expression.root).toEqual(I("1"));
    expect(apply("x^0",[domain()]).steps).toEqual([]);
  });
  it("keeps original cancellation domain restrictions for difference of squares",()=>{
    const s="(x^2-1)/(x-1)";
    expect(apply(s,[domain()]).steps).toEqual([]);
    expect(apply(s,[domain(),p("eq","1")]).steps).toEqual([]);
    const r=apply(s,[domain(),p("gt","1")]);
    expect(r.expression.root).toEqual(parse("x+1").root);
    expect(r.steps[0].conditions).toContainEqual({predicate:{kind:"comparison",symbolId:"x",relation:"neq",value:I("1")},role:"source-domain",truth:"true"});
  });
  it("rewrites real square roots, not arbitrary complex square roots",()=>{
    expect(formatMathematicalExpression(apply("sqrt(x^2)",[domain()]).expression)).toBe("abs(x)");
    const r=apply("sqrt(x^2)",[p("ge")]);
    expect(r.expression.root).toEqual(x);
    expect(r.steps.map(s=>s.ruleId)).toEqual(["real-square-root","nonnegative-absolute"]);
    expect(apply("sqrt(x^2)",[domain("x","complex")]).steps).toEqual([]);
    expect(apply("ln(x^2)",[domain("x","complex")]).steps).toEqual([]);
  });
  it("rejects foreign assumption scopes",()=>{
    const a=parse("x+0");
    expect(()=>rewrite(a,{context:context({...a,symbols:[{id:"x",name:"other"},{id:"y",name:"y"}]})})).toThrow(/different symbol table/);
  });
});
describe("MK-B01 declarative registry and execution bounds",()=>{
  it("matches repeated captures structurally and uses rule registry order",()=>{
    const listPattern={kind:"operator",operator:"list",args:[capture(),capture()]} as const;
    const r=registry([rule("same",listPattern,capture()),rule("later",listPattern,literal("9"))]);
    expect(rewrite(parse("[x,x]"),{registry:r}).expression.root).toEqual(x);
    expect(rewrite(parse("[x,y]"),{registry:r}).steps).toEqual([]);
    expect(rewrite(parse("[x,x]"),{registry:r}).steps[0].ruleId).toBe("same");
  });
  it("detects repeated full AST states without relying on a hash",()=>{
    const r=registry([rule("up",literal("1"),literal("2")),rule("down",literal("2"),literal("1"))]);
    const result=rewrite(parse("1"),{registry:r});
    expect(result.status).toBe("cycle");expect(result.steps.map(s=>s.ruleId)).toEqual(["up","down"]);
    expect(result.expression.root).toEqual(I("1"));
  });
  it("reports step limit with last validated result",()=>{
    const r=registry([rule("up",literal("1"),literal("2")),rule("next",literal("2"),literal("3"))]);
    const result=rewrite(parse("1"),{registry:r,budget:{maxSteps:1}});
    expect(result.status).toBe("step-limit");expect(result.expression.root).toEqual(I("2"));expect(result.steps).toHaveLength(1);
    expect(rewrite(parse("1"),{registry:registry([rule("up",literal("1"),literal("2"))]),budget:{maxSteps:1}}).status).toBe("fixed-point");
  });
  it("skips identical replacement instead of declaring a cycle",()=>{
    const r=registry([rule("same",capture(),capture())]);
    expect(rewrite(parse("x"),{registry:r})).toMatchObject({status:"fixed-point",steps:[]});
  });
  it("enforces work and history storage caps",()=>{
    const a=parse("1+0");
    expect(rewrite(a,{budget:{maxWork:1}})).toMatchObject({status:"work-limit",expression:a,steps:[],work:1});
    expect(rewrite(a,{budget:{maxStoredChars:1}})).toMatchObject({status:"storage-limit",expression:a,steps:[],storedChars:0});
    const result=rewrite(a,{budget:{maxStoredChars:mathematicalStructuralNormalForm(a).length}});
    expect(result).toMatchObject({status:"storage-limit",expression:a,steps:[]});
  });
  it("rejects growth beyond the portable AST depth before publishing a candidate",()=>{
    let root:MathematicalNode=I("1");for(let i=0;i<63;i++)root={kind:"negate",operand:root};
    const a={schemaVersion:1,symbols,root};
    const grow=registry([rule("grow",literal("1"),{kind:"operator",operator:"negate",args:[literal("1")]})]);
    const result=rewrite(a,{registry:grow});
    expect(result.status).toBe("size-limit");expect(result.steps).toEqual([]);expect(result.expression.root).toEqual(root);
  });
  it("rejects unbound captures, malformed operators, duplicate IDs and invalid guard references",()=>{
    expect(()=>registry([rule("unbound",literal("1"),capture())])).toThrow(/Unbound/);
    expect(()=>registry([rule("bad",capture(),{kind:"operator",operator:"divide",args:[capture()]})])).toThrow(/arity/);
    const r=rule("same",literal("1"),literal("2"));
    expect(()=>registry([r,r])).toThrow(/Duplicate/);
    expect(()=>registry([{...r,guards:[{kind:"scalar",capture:"x"}]}])).toThrow(/Unbound/);
    expect(()=>registry([{...r,id:"bad\n"}])).toThrow(/identifier/);
    expect(()=>rewrite(parse("1"),{registry:{rules:[r]}})).toThrow(/createMathematicalRuleRegistry/);
    expect(()=>rewrite(parse("1"),{budget:{maxSteps:MATHEMATICAL_REWRITE_LIMITS.maxSteps+1}})).toThrow(/budget/);
    expect(()=>rewrite(parse("1"),{budget:{maxWork:0}})).toThrow(/budget/);
    expect(()=>rewrite(parse("1"),{budget:{get maxSteps():number{throw Error("getter executed");}}})).toThrow(/data field/);
  });
  it("detaches rule data and rejects circular patterns and getters",()=>{
    const r={...rule("mutable",literal("1"),literal("2"))};
    const registered=registry([r]);r.replacement=literal("9");
    expect(rewrite(parse("1"),{registry:registered}).expression.root).toEqual(I("2"));
    expect(Object.isFrozen(registered.rules)).toBe(true);
    const cyclic:any={kind:"operator",operator:"negate",args:[]};cyclic.args.push(cyclic);
    expect(()=>registry([rule("cycle",cyclic,literal("2"))])).toThrow(/limits/);
    expect(()=>registry([{...r,get description(){throw Error("getter executed");}}])).toThrow(/data field/);
    expect(NATIVE_MATHEMATICAL_RULES.rules.length).toBeGreaterThan(10);
  });
});
