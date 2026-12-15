import {describe,it,expect} from "vitest";
import {createMathematicalDerivation as create,verifyMathematicalDerivation as verify,serializeMathematicalDerivation as serialize,
  parseMathematicalDerivation as parse, MATHEMATICAL_DERIVATION_LIMITS, type MathematicalDerivation} from "../../../packages/core/src/mathematicalDerivation";
import {parseMathematicalExpression} from "../../../packages/core/src/mathematicalParser";
import {createMathematicalAssumptions} from "../../../packages/core/src/mathematicalAssumptions";
import {differentiateMathematicalExpression} from "../../../packages/core/src/mathematicalDifferentiation";
import {createExactMathematicalMatrix as matrix,rowReduceMathematicalMatrix as reduce} from "../../../packages/core/src/mathematicalLinearAlgebra";
import {makeExactInteger as I,makeExactRational as Q} from "../../../packages/core/src/mathematicalExactArithmetic";
import {structuralHash,canonicalJsonStringify} from "../../../packages/core/src/documentIdentity";
const symbols=[{id:"x",name:"x"}],assumptions=[{kind:"domain",symbolId:"x",domain:"real"}];
function ast(s:string){const r=parseMathematicalExpression(s,symbols);if(!r.ok)throw Error(r.diagnostic.message);return r.ast;}
const derivativeRequest={kind:"differentiate",input:ast("x^2*sin(x)"),variableId:"x",assumptions} as const;
function rehash(trace:MathematicalDerivation){const {traceHash,...payload}=trace;return {...payload,traceHash:structuralHash(payload)};}
describe("MK-B07 derivation generation and native replay",()=>{
  it("replays the actual product-rule stage and exact simplified derivative",()=>{
    const r=create(derivativeRequest),d=differentiateMathematicalExpression(derivativeRequest.input,"x",{context:createMathematicalAssumptions(derivativeRequest.input,assumptions)});
    expect(r.coverage).toBe("complete");expect(r.nativeStatus).toBe("value");expect(r.steps[0].ruleId).toBe("differentiate-product");
    expect(r.steps[0].after).toEqual(d.stages[0].raw);expect(r.steps[0].detail).toMatchObject({order:1,rules:d.rules});
    expect(r.result).toMatchObject({derivative:d.derivative});
    expect(verify(r)).toMatchObject({status:"verified",trace:r});
    expect(parse(serialize(r))).toEqual(r);expect(create(derivativeRequest)).toEqual(r);
    expect(Object.isFrozen(r.steps[0])).toBe(true);
    for(const step of r.steps){expect(step.inputHash).toBe(structuralHash(step.before));expect(step.outputHash).toBe(structuralHash(step.after));}
  });
  it("replays actual rational row operations to exact RREF and rank",()=>{
    const a=matrix([[I("0"),Q("1","2"),I("1")],[I("2"),I("4"),I("6")]]),r=create({kind:"row-reduction",input:a});
    const expected=reduce(a);
    expect(r.result).toMatchObject({matrix:expected.matrix,rank:expected.rank});expect(r.steps.length).toBe(expected.operations.length);
    expect(r.steps.map(s=>s.detail)).toEqual(expected.operations);
    for(let i=1;i<r.steps.length;i++)expect(r.steps[i].inputHash).toBe(r.steps[i-1].outputHash);
    expect(verify(parse(serialize(r))).status).toBe("verified");
  });
  it("retains unresolved derivative domain restrictions and does not claim regularity",()=>{
    const r=create({kind:"differentiate",input:ast("sin(x)/x"),variableId:"x",assumptions});
    expect(r.nativeStatus).toBe("conditional");expect(r.steps[0].checkStatus).toBe("conditional");
    expect(r.conditions).toContainEqual(expect.objectContaining({role:"source-domain",requirement:"nonzero",truth:"unknown"}));
    expect(verify(r).status).toBe("verified");
  });
  it("retains proved rewrite restrictions and unexecuted conditional previews separately",()=>{
    const input=ast("(x^2-1)/(x-1)");
    const unproved=create({kind:"simplify",input,assumptions});
    expect(unproved.result).toMatchObject({expression:{root:{kind:"divide"}},conditionalCandidate:{status:"conditional"}});
    expect(unproved.conditions).toContainEqual(expect.objectContaining({truth:"unknown",role:"source-domain"}));
    expect(unproved.steps.every(s=>!s.ruleId.startsWith("difference-of-squares"))).toBe(true);
    const proved=create({kind:"simplify",input,assumptions:[...assumptions,{kind:"comparison",symbolId:"x",relation:"gt",value:I("1")}]});
    expect(proved.steps.length).toBeGreaterThan(0);expect(proved.steps.flatMap(s=>s.conditions)).toContainEqual(expect.objectContaining({truth:"true",role:"source-domain"}));
    expect(verify(proved).status).toBe("verified");
  });
  it("does not invent steps for unsupported or undefined calculations",()=>{
    const r=create({kind:"differentiate",input:ast("abs(x)"),variableId:"x",assumptions:[{kind:"comparison",symbolId:"x",relation:"eq",value:I("0")}]});
    expect(r.nativeStatus).toBe("nondifferentiable");expect(r.steps).toEqual([]);expect(r.result).toMatchObject({derivative:null});
    expect(verify(r).status).toBe("verified");
  });
  it.each([
    {kind:"rewrite",input:ast("x+0"),assumptions},
    {kind:"substitute",input:ast("x^2"),bindings:[{symbolId:"x",expression:ast("3")}]},
    {kind:"polynomial-expand",input:ast("(x+1)^3"),variableId:"x",domain:"Z"},
    {kind:"factor",input:ast("x^2-1"),variableId:"x"},
    {kind:"solve",input:ast("x^2+1=0"),variableId:"x",domain:"complex"},
    {kind:"integrate",input:ast("x^3"),variableId:"x"},
  ])("replays the reviewed $kind native operation without inventing internal steps",request=>{
    const r=create(request);expect(r.coverage).toBe("complete");expect(r.steps.length).toBeGreaterThan(0);expect(verify(r).status).toBe("verified");
  });
  it("labels partial higher-degree algebra separately from trace completeness",()=>{
    const r=create({kind:"solve",input:ast("x^3-2"),variableId:"x",domain:"real"});
    expect(r.nativeStatus).toBe("partial");expect(r.coverage).toBe("complete");expect(verify(r).status).toBe("verified");
  });
  it("labels step truncation and verifies retained prefix rather than claiming completion",()=>{
    const a=matrix([[I("1"),I("2")],[I("3"),I("4")]]),r=create({kind:"row-reduction",input:a},{maxSteps:1});
    expect(r.coverage).toBe("truncated");expect(r.steps).toHaveLength(1);
    expect(verify(r).status).toBe("verified-prefix");expect(parse(serialize(r))).toEqual(r);
    const zero=create(derivativeRequest,{maxSteps:0});expect(zero.coverage).toBe("truncated");expect(zero.steps).toEqual([]);
  });
  it("bounds serialized trace bytes and explicitly marks omitted result or steps",()=>{
    const full=create(derivativeRequest),r=create(derivativeRequest,{maxBytes:2000});
    expect(r.coverage).toBe("truncated");expect(new TextEncoder().encode(serialize(r)).length).toBeLessThanOrEqual(2000);
    expect(r.resultHash).toBe(full.resultHash);expect(verify(r).status).toBe("verified-prefix");
    expect(()=>create(derivativeRequest,{maxBytes:1024})).toThrow(/budget/);
  });
  it("rejects edited records even after the attacker recomputes all affected hashes",()=>{
    const r=create(derivativeRequest),tampered=JSON.parse(serialize(r)) as MathematicalDerivation;
    const steps=tampered.steps.map((s,i)=>i===0?{...s,after:s.before,outputHash:s.inputHash}:s);
    expect(verify({...tampered,steps}).status).toBe("invalid");
    expect(verify(rehash({...tampered,steps}))).toMatchObject({status:"invalid",trace:null});
    expect(()=>parse(canonicalJsonStringify(rehash({...tampered,nativeStatus:"complete"})))).toThrow(/replay/);
  });
  it("rejects fabricated rule IDs, missing conditions, misleading coverage and versions",()=>{
    const r=create({kind:"differentiate",input:ast("1/x"),variableId:"x",assumptions});
    for(const v of [{...r,steps:r.steps.map(s=>({...s,ruleId:"invented"}))},{...r,conditions:[]},{...r,coverage:"truncated" as const}]){
      expect(verify(rehash(v)).status).toBe("invalid");
    }
    expect(verify({...r,engineVersion:2}).status).toBe("invalid");
  });
  it("rejects getters, cycles, unsupported recipes and oversized inputs before replay",()=>{
    expect(()=>create({kind:"rewrite",get input(){throw Error("getter executed");}})).toThrow(/data field/);
    const cyclic:any={kind:"rewrite"};cyclic.input=cyclic;expect(()=>create(cyclic)).toThrow(/cyclic/);
    expect(()=>create({kind:"magic",input:ast("x")})).toThrow(/Unsupported/);
    expect(()=>create(derivativeRequest,{maxSteps:MATHEMATICAL_DERIVATION_LIMITS.maxSteps+1})).toThrow(/budget/);
    expect(()=>parse(" ".repeat(MATHEMATICAL_DERIVATION_LIMITS.maxBytes+1))).toThrow(/limit/);
  });
});
