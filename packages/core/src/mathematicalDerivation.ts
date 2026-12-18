import { canonicalJsonStringify, structuralHash, type CanonicalJsonValue, type StructuralHash } from "./documentIdentity";
import { validateMathematicalAst, type MathematicalAst } from "./mathematicalAst";
import { createMathematicalAssumptions } from "./mathematicalAssumptions";
import { rewriteMathematicalExpression, type MathematicalRewriteStep } from "./mathematicalRewriting";
import { simplifyMathematicalExpression, substituteMathematicalExpression, type MathematicalSimplificationOutcome } from "./mathematicalSimplification";
import { differentiateMathematicalExpression } from "./mathematicalDifferentiation";
import { mathematicalPolynomialFromAst } from "./mathematicalPolynomial";
import { factorMathematicalExpression, solveMathematicalEquation, integrateMathematicalExpression } from "./mathematicalAlgebra";
import { validateExactMathematicalMatrix, rowReduceMathematicalMatrix, replayMathematicalRowOperations } from "./mathematicalLinearAlgebra";

export const MATHEMATICAL_DERIVATION_VERSION=1 as const;
export const MATHEMATICAL_DERIVATION_LIMITS=Object.freeze({maxSteps:256,maxBytes:2097152,maxRequestBytes:524288});
export const DEFAULT_MATHEMATICAL_DERIVATION_BUDGET=Object.freeze({maxSteps:128,maxBytes:1048576});
export type MathematicalDerivationBudget=Readonly<{maxSteps:number;maxBytes:number}>;
export type MathematicalDerivationRequest=
  |Readonly<{kind:"rewrite"|"simplify";input:MathematicalAst;assumptions?:unknown;branchPolicy?:"unspecified"|"principal"}>
  |Readonly<{kind:"differentiate";input:MathematicalAst;variableId:string;order?:number;simplify?:boolean;assumptions?:unknown;branchPolicy?:"unspecified"|"principal"}>
  |Readonly<{kind:"substitute";input:MathematicalAst;bindings:unknown}>
  |Readonly<{kind:"polynomial-expand";input:MathematicalAst;variableId:string;domain:"Z"|"Q"}>
  |Readonly<{kind:"factor"|"integrate";input:MathematicalAst;variableId:string}>
  |Readonly<{kind:"solve";input:MathematicalAst;variableId:string;domain:"real"|"complex"}>
  |Readonly<{kind:"row-reduction";input:unknown;form?:"echelon"|"rref"}>;
export type MathematicalDerivationStep=Readonly<{index:number;ruleId:string;ruleVersion:1;
  inputHash:StructuralHash;outputHash:StructuralHash;before:CanonicalJsonValue;after:CanonicalJsonValue;
  explanation:string;conditions:readonly CanonicalJsonValue[];detail:CanonicalJsonValue;
  checkStatus:"engine-recorded"|"conditional"}>;
export type MathematicalDerivation=Readonly<{
  schemaVersion:1;engineVersion:1;request:CanonicalJsonValue;budget:MathematicalDerivationBudget;
  inputHash:StructuralHash;nativeStatus:string;coverage:"complete"|"truncated";
  resultHash:StructuralHash;resultIncluded:boolean;result:CanonicalJsonValue;
  conditionsIncluded:boolean;conditions:readonly CanonicalJsonValue[];steps:readonly MathematicalDerivationStep[];
  traceHash:StructuralHash;
}>;
export type MathematicalDerivationVerification=Readonly<{status:"verified"|"verified-prefix"|"invalid";
  trace:MathematicalDerivation|null;message:string}>;
const bad=(message:string):never=>{throw new TypeError(message);};
const bytes=(s:string)=>new TextEncoder().encode(s).length;
const encode=(value:unknown)=>canonicalJsonStringify(value);
const size=(value:unknown)=>bytes(encode(value));

/** Reject accessors, custom prototypes, cycles, and oversized raw data BEFORE canonical hashing. */
function boundedData(input:unknown,maximum:number):CanonicalJsonValue{
  let nodes=0,chars=0;
  const seen=new Set<object>();
  function visit(v:unknown,depth:number):CanonicalJsonValue{
    if(++nodes>150000||depth>90)return bad("Derivation JSON exceeds structural limits.");
    if(v===null||typeof v==="boolean")return v;
    if(typeof v==="number"){if(!Number.isFinite(v))return bad("Nonfinite derivation data.");return Object.is(v,-0)?0:v;}
    if(typeof v==="string"){chars+=v.length;if(chars>maximum)return bad("Derivation JSON exceeds byte budget.");return v;}
    if(!v||typeof v!=="object"||seen.has(v))return bad("Invalid or cyclic derivation data.");
    seen.add(v);
    try{
      if(Array.isArray(v)){
        if(Object.getPrototypeOf(v)!==Array.prototype||v.length>16384||Reflect.ownKeys(v).length!==v.length+1)return bad("Invalid derivation array.");
        return Object.freeze(Array.from({length:v.length},(_,i)=>{
          const d=Object.getOwnPropertyDescriptor(v,String(i));
          if(!d||!d.enumerable||!("value" in d))return bad("Expected derivation data element.");return visit(d.value,depth+1);
        }));
      }
      if(![Object.prototype,null].includes(Object.getPrototypeOf(v)))return bad("Invalid derivation object.");
      const out:Record<string,CanonicalJsonValue>=Object.create(null),keys=Reflect.ownKeys(v);
      if(keys.length>256)return bad("Too many derivation object fields.");
      for(const k of keys){
        if(typeof k!=="string")return bad("Invalid derivation key.");
        const d=Object.getOwnPropertyDescriptor(v,k);
        if(!d||!d.enumerable||!("value" in d))return bad("Expected derivation data field.");
        chars+=k.length;if(chars>maximum)return bad("Derivation JSON exceeds byte budget.");
        out[k]=visit(d.value,depth+1);
      }
      return Object.freeze(out);
    }finally{seen.delete(v);}
  }
  const value=visit(input,0);if(size(value)>maximum)return bad("Derivation JSON exceeds byte budget.");return value;
}
function record(v:CanonicalJsonValue,required:readonly string[],optional:readonly string[]=[]):Record<string,CanonicalJsonValue>{
  if(v===null||typeof v!=="object"||Array.isArray(v))return bad("Expected derivation record.");
  const r=v as Record<string,CanonicalJsonValue>;
  if(required.some(k=>!Object.hasOwn(r,k))||Object.keys(r).some(k=>!required.includes(k)&&!optional.includes(k)))return bad("Invalid derivation record fields.");
  return r;
}
function budget(input:unknown):MathematicalDerivationBudget{
  const r=record(boundedData(input,1024),[],["maxSteps","maxBytes"]);
  const n=(k:keyof MathematicalDerivationBudget,min:number)=>{
    const v=r[k]===undefined?DEFAULT_MATHEMATICAL_DERIVATION_BUDGET[k]:r[k];
    if(typeof v!=="number"||!Number.isSafeInteger(v)||v<min||v>MATHEMATICAL_DERIVATION_LIMITS[k])return bad("Invalid derivation budget: "+k);
    return v;
  };
  return Object.freeze({maxSteps:n("maxSteps",0),maxBytes:n("maxBytes",1024)});
}
// Engine outputs are already validated plain data. Clone/freeze the selected bounded payload for publication.
function json(v:unknown):CanonicalJsonValue{return boundedData(v,MATHEMATICAL_DERIVATION_LIMITS.maxBytes);}
type StepInput=Readonly<{ruleId:string;before:unknown;after:unknown;explanation:string;conditions?:readonly unknown[];detail?:unknown;conditional?:boolean}>;
type Run=Readonly<{status:string;result:unknown;conditions:readonly unknown[];emit:(fn:(s:StepInput)=>boolean)=>void;nativeTruncated?:boolean}>;
function rewriteStep(step:MathematicalRewriteStep):StepInput{
  return {ruleId:step.ruleId,before:step.before,after:step.after,explanation:step.description,conditions:step.conditions,
    detail:{path:step.path,guards:step.guards}};
}
function run(request:CanonicalJsonValue):Run{
  const r=record(request,["kind","input"],["assumptions","branchPolicy","variableId","order","simplify","bindings","domain","form"]);
  if(r.kind==="row-reduction"){
    record(request,["kind","input"],["form"]);
    if(r.form!==undefined&&r.form!=="echelon"&&r.form!=="rref")return bad("Invalid derivation row form.");
    const source=validateExactMathematicalMatrix(r.input),out=rowReduceMathematicalMatrix(source,{form:r.form as "echelon"|"rref"|undefined});
    return {status:out.status,result:{matrix:out.matrix,rank:out.rank,pivotColumns:out.pivotColumns,form:out.form},conditions:[],nativeTruncated:out.status==="limit",
      emit:fn=>{
        let current=source;
        for(const op of out.operations){
          const next=replayMathematicalRowOperations(current,[op]);
          const explanation=op.kind==="swap"?"Swap two rows.":op.kind==="scale"?"Multiply a row by a nonzero exact factor.":"Add an exact multiple of one row to another.";
          if(!fn({ruleId:"row-"+op.kind,before:current,after:next,explanation,detail:op}))break;
          current=next;
        }
      }};
  }
  const source=validateMathematicalAst(r.input);
  const variable=()=>typeof r.variableId==="string"?r.variableId:bad("Expected derivation variable ID.");
  const context=()=>{
    if(r.branchPolicy!==undefined&&r.branchPolicy!=="principal"&&r.branchPolicy!=="unspecified")return bad("Invalid branch policy.");
    return createMathematicalAssumptions(source,r.assumptions??[],r.branchPolicy as "principal"|"unspecified"|undefined);
  };
  if(r.kind==="rewrite"||r.kind==="simplify"){
    record(request,["kind","input"],["assumptions","branchPolicy"]);
    const ctx=context(),out=r.kind==="rewrite"?rewriteMathematicalExpression(source,{context:ctx}):simplifyMathematicalExpression(source,{context:ctx});
    const candidate=r.kind==="simplify"?(out as MathematicalSimplificationOutcome).conditionalCandidate:undefined;
    return {status:out.status,result:{expression:out.expression,...(candidate?{conditionalCandidate:candidate}:{})},
      conditions:[...out.definedness.obligations,...out.steps.flatMap(s=>s.conditions),...(candidate?.conditions??[])],nativeTruncated:out.status!=="fixed-point",
      emit:fn=>{for(const s of out.steps)if(!fn(rewriteStep(s)))break;}};
  }
  if(r.kind==="differentiate"){
    record(request,["kind","input","variableId"],["assumptions","branchPolicy","order","simplify"]);
    if(r.order!==undefined&&typeof r.order!=="number"||r.simplify!==undefined&&typeof r.simplify!=="boolean")return bad("Invalid derivative options.");
    const out=differentiateMathematicalExpression(source,variable(),{context:context(),order:r.order as number|undefined,simplify:r.simplify as boolean|undefined});
    return {status:out.status,result:{derivative:out.derivative,completedOrder:out.completedOrder,diagnostics:out.diagnostics},
      conditions:[...out.conditions,...out.stages.flatMap(s=>s.simplification?.steps.flatMap(t=>t.conditions)??[])],nativeTruncated:out.status==="limit",
      emit:fn=>{
        let current=source;
        for(const stage of out.stages){
          const rules=out.rules.filter(rule=>rule.order===stage.order),rootRule=rules.find(rule=>rule.path.length===0);
          const conditions=out.conditions.filter(c=>c.order===stage.order);
          // B03 records actual recursive calls but not per-call intermediate output trees.
          // Emit one real stage with its actual call list, not fabricated sequential rewrites.
          if(!fn({ruleId:"differentiate-"+(rootRule?.ruleId??"stage"),before:current,after:stage.raw,
            explanation:"Apply the recorded derivative rules to produce the raw derivative.",
            conditions,conditional:conditions.some(c=>c.truth==="unknown"),detail:{order:stage.order,rules}}))return;
          for(const s of stage.simplification?.steps??[])if(!fn(rewriteStep(s)))return;
          current=stage.expression;
        }
      }};
  }
  if(r.kind==="substitute"){
    record(request,["kind","input","bindings"]);const out=substituteMathematicalExpression(source,r.bindings);
    return {status:out.definedness.status==="defined"?"value":out.definedness.status,result:out.expression,conditions:out.definedness.obligations,emit:fn=>{if(out.replacedOccurrences)fn({ruleId:"simultaneous-substitution",
      before:source,after:out.expression,explanation:"Substitute the bound free symbols simultaneously.",detail:{bindings:out.bindings,replacedOccurrences:out.replacedOccurrences}});}};
  }
  if(r.kind==="polynomial-expand"){
    record(request,["kind","input","variableId","domain"]);
    if(r.domain!=="Z"&&r.domain!=="Q")return bad("Invalid polynomial domain.");
    const out=mathematicalPolynomialFromAst(source,variable(),r.domain);
    return {status:out.status,result:out,conditions:[],nativeTruncated:out.status==="limit",
      emit:fn=>{if(out.status==="value")fn({ruleId:"polynomial-expansion",before:source,after:out.polynomial,
        explanation:"Convert the supported exact AST to its normalized sparse polynomial."});}};
  }
  if(r.kind==="factor"||r.kind==="solve"||r.kind==="integrate"){
    record(request,r.kind==="solve"?["kind","input","variableId","domain"]:["kind","input","variableId"]);
    if(r.kind==="solve"&&r.domain!=="real"&&r.domain!=="complex")return bad("Invalid solution domain.");
    const out=r.kind==="factor"?factorMathematicalExpression(source,variable()):
      r.kind==="solve"?solveMathematicalEquation(source,variable(),{domain:r.domain as "real"|"complex"}):integrateMathematicalExpression(source,variable());
    // B05 has result certificates, not internal elementary-step logs; attest only the actual operation.
    return {status:out.status,result:out,conditions:[],nativeTruncated:out.status==="limit",
      emit:fn=>{if(out.result&&["value","complete","partial","all","none"].includes(out.status))
        fn({ruleId:"polynomial-"+r.kind,before:source,after:out.result,explanation:"Run the bounded exact polynomial "+r.kind+" operation; inspect its actual result and residual."});}};
  }
  return bad("Unsupported derivation operation.");
}
/** Execute only reviewed native recipes (no caller-supplied claimed output or custom rule registry). */
export function createMathematicalDerivation(input:MathematicalDerivationRequest|unknown,options:Partial<MathematicalDerivationBudget>={}):MathematicalDerivation{
  const request=boundedData(input,MATHEMATICAL_DERIVATION_LIMITS.maxRequestBytes),limits=budget(options);
  const r=record(request,["kind","input"],["assumptions","branchPolicy","variableId","order","simplify","bindings","domain","form"]);
  // Reject too-small envelopes before any mathematical execution.
  if(size(request)+700>limits.maxBytes)return bad("Derivation request exceeds trace budget.");
  const out=run(request),steps:MathematicalDerivationStep[]=[];
  const base={schemaVersion:1 as const,engineVersion:1 as const,request,budget:limits,inputHash:structuralHash(r.input),
    nativeStatus:out.status,resultHash:structuralHash(out.result)};
  let coverage:"complete"|"truncated"=out.nativeTruncated?"truncated":"complete";
  let result:CanonicalJsonValue=null,resultIncluded=false,conditions:readonly CanonicalJsonValue[]=Object.freeze([]),conditionsIncluded=false;
  // Account for canonical UTF-8 envelope, hash, separators and conservative flag overhead.
  let used=size({...base,coverage:"truncated",result:null,resultIncluded:false,conditions:[],conditionsIncluded:false,steps:[],traceHash:"sha256:"+"0".repeat(64)})+16;
  if(used>limits.maxBytes)return bad("Derivation envelope exceeds trace budget.");
  // Conditions have priority over result/steps; omission is explicit, never treated as proof.
  const retain=(v:unknown):CanonicalJsonValue|undefined=>{
    try{const item=json(v),length=size(item);if(used+length<=limits.maxBytes){used+=length;return item;}}catch(e){if(!(e instanceof TypeError))throw e;}
    coverage="truncated";return undefined;
  };
  const obligations=retain(out.conditions);
  if(obligations!==undefined){conditions=obligations as readonly CanonicalJsonValue[];conditionsIncluded=true;}
  // Reserve the prefix before storing the optional complete native result.
  out.emit(s=>{
    if(steps.length>=limits.maxSteps){coverage="truncated";return false;}
    try{
      const before=json(s.before),after=json(s.after),step=Object.freeze({index:steps.length,ruleId:s.ruleId,ruleVersion:1,
        inputHash:structuralHash(before),outputHash:structuralHash(after),before,after,explanation:s.explanation,
        conditions:json(s.conditions??[]),detail:json(s.detail??null),checkStatus:s.conditional?"conditional":"engine-recorded"});
      const length=size(step)+1;
      if(used+length>limits.maxBytes){coverage="truncated";return false;}
      used+=length;steps.push(step as MathematicalDerivationStep);return true;
    }catch(e){if(!(e instanceof TypeError))throw e;coverage="truncated";return false;}
  });
  const retained=retain(out.result);if(retained!==undefined){result=retained;resultIncluded=true;}
  const payload=Object.freeze({...base,coverage,resultIncluded,result,conditionsIncluded,conditions,steps:Object.freeze(steps)});
  const trace=Object.freeze({...payload,traceHash:structuralHash(payload)});
  if(size(trace)>limits.maxBytes)return bad("Derivation envelope exceeds trace budget.");
  return trace;
}
/** Recompute the exact recipe and every retained record; an edited and rehashed step still fails. */
export function verifyMathematicalDerivation(input:unknown):MathematicalDerivationVerification{
  try{
    const raw=boundedData(input,MATHEMATICAL_DERIVATION_LIMITS.maxBytes),r=record(raw,
      ["schemaVersion","engineVersion","request","budget","inputHash","nativeStatus","coverage","resultHash","resultIncluded","result","conditionsIncluded","conditions","steps","traceHash"]);
    if(r.schemaVersion!==1||r.engineVersion!==1)return bad("Unsupported derivation engine or format version.");
    const {traceHash,...payload}=r;
    if(structuralHash(payload)!==traceHash)return bad("Derivation content hash mismatch.");
    const expected=createMathematicalDerivation(r.request,budget(r.budget));
    if(encode(expected)!==encode(raw))return bad("Derivation replay does not match the recorded operation.");
    return Object.freeze({status:expected.coverage==="complete"?"verified":"verified-prefix",trace:expected,
      message:expected.coverage==="complete"?"Native replay matches the recorded trace.":"Native replay matches the retained prefix; trace is truncated."});
  }catch(e){return Object.freeze({status:"invalid",trace:null,message:e instanceof Error?e.message:"Invalid derivation."});}
}
export function serializeMathematicalDerivation(trace:unknown):string{
  const checked=verifyMathematicalDerivation(trace);
  if(!checked.trace)return bad(checked.message);return encode(checked.trace);
}
export function parseMathematicalDerivation(raw:string):MathematicalDerivation{
  if(typeof raw!=="string"||raw.length>MATHEMATICAL_DERIVATION_LIMITS.maxBytes||bytes(raw)>MATHEMATICAL_DERIVATION_LIMITS.maxBytes)return bad("Derivation file exceeds byte limit.");
  const checked=verifyMathematicalDerivation(JSON.parse(raw));if(!checked.trace)return bad(checked.message);return checked.trace;
}
