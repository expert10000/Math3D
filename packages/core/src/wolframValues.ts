import { canonicalJsonStringify as json, structuralHash } from "./documentIdentity";
import { requireBoundedMathData } from "./mathematicalCertificate";
import { validateMathematicalAst, type MathematicalAst } from "./mathematicalAst";
import { validateExactMathematicalValue as exact, type MathematicalExactValue as Q } from "./mathematicalExactArithmetic";
import { createExactMathematicalMatrix } from "./mathematicalLinearAlgebra";
import { validateAlgebraicReal, type AlgebraicReal } from "./mathematicalAlgebraicReal";
import { createMathematicalAssumptions, type MathematicalPredicate } from "./mathematicalAssumptions";

export type WolframValue = Q | AlgebraicReal |
  {kind:"matrix";rows:readonly (readonly Q[])[]} |
  {kind:"decimal";value:string;precision:number;accuracy:number} |
  {kind:"complex";real:Q;imaginary:Q} |
  {kind:"tensor";shape:number[];values:Q[]} |
  {kind:"expression";expression:MathematicalAst;conditions:readonly MathematicalPredicate[]} |
  {kind:"unevaluated-integral";integrand:MathematicalAst;variableId:string} |
  {kind:"infinity";sign:-1|1} | {kind:"indeterminate"|"missing"} |
  {kind:"artifact";providerVersion:string;format:"InputForm"|"LaTeX";display:string;hash:string};
export type WolframValues={version:1;provider:"wolfram";values:Record<string,WolframValue>};

function invalid():never {throw TypeError("Invalid or unsupported Wolfram value.");}
function read(v:WolframValue):WolframValue {
  switch(v.kind) {
    case "integer":case "rational":return exact(v);
    case "algebraic-real":return validateAlgebraicReal(v);
    case "matrix":return {kind:v.kind,rows:createExactMathematicalMatrix(v.rows).values};
    case "complex":return {kind:v.kind,real:exact(v.real),imaginary:exact(v.imaginary)};
    case "decimal":
      if(typeof v.value!=="string" || !/^-?\d{1,256}\.\d{1,256}$/.test(v.value) ||
         !Number.isInteger(v.precision) || v.precision<1 || v.precision>256 ||
         !Number.isInteger(v.accuracy) || Math.abs(v.accuracy)>512) invalid();
      return {kind:v.kind,value:v.value,precision:v.precision,accuracy:v.accuracy};
    case "tensor":
      if(!Array.isArray(v.shape)||v.shape.length<1||v.shape.length>6||
        !v.shape.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=128)||
        !Array.isArray(v.values)||v.shape.reduce((a,b)=>a*b,1)!==v.values.length) invalid();
      return {kind:v.kind,shape:[...v.shape],values:v.values.map(exact)};
    case "expression":{
      const expression=validateMathematicalAst(v.expression);
      const {assumptions}=createMathematicalAssumptions(expression,v.conditions);
      return {kind:v.kind,expression,conditions:assumptions};
    }
    case "unevaluated-integral":{
      const integrand=validateMathematicalAst(v.integrand);
      if(!integrand.symbols.some(s=>s.id===v.variableId)) invalid();
      return {kind:v.kind,integrand,variableId:v.variableId};
    }
    case "infinity":
      if(v.sign!==1&&v.sign!==-1) invalid();
      return {kind:v.kind,sign:v.sign};
    case "indeterminate":case "missing":return {kind:v.kind};
    case "artifact":{
      const {providerVersion,format,display,hash}=v;
      if(typeof providerVersion!=="string" || !providerVersion || providerVersion.length>256 ||
         (format!=="InputForm"&&format!=="LaTeX") || typeof display!=="string" || display.length>8192 ||
         structuralHash({providerVersion,format,display})!==hash) invalid();
      return {kind:v.kind,providerVersion,format,display,hash};
    }
    default:return invalid();
  }
}

/** A data-only interchange envelope. Display strings never enter the expression parser. */
export function readWolframValues(raw:unknown):WolframValues {
  requireBoundedMathData(raw);
  const data=raw as WolframValues;
  if(data.version!==1 || data.provider!=="wolfram" || !data.values || typeof data.values!=="object" ||
    Array.isArray(data.values)) invalid();
  const entries=Object.entries(data.values);
  if(!entries.length||entries.length>32) invalid();
  const values=Object.fromEntries(entries.map(([name,v])=>{
    if(!/^[a-z][a-zA-Z0-9]{0,47}$/.test(name)) invalid();
    return [name,read(v)];
  }));
  const result={version:1 as const,provider:"wolfram" as const,values};
  if(json(result)!==json(data))invalid();
  return result;
}
export function reopenWolframValues(text:string) {
  if(typeof text!=="string"||text.length>131072) invalid();
  return readWolframValues(JSON.parse(text));
}
