import { MATHEMATICAL_NUMERIC_LIMITS, compileMathematicalNumericExpression, type MathematicalNumericPlan } from "./mathematicalNumericEvaluator";
import type { MathematicalAst } from "./mathematicalAst";

export const MATHEMATICAL_SCIENTIFIC_LIMITS = Object.freeze({ maxDimension: 16, maxSteps: 4096, maxAttempts: 8192, maxEvaluations: 65536, maxWork: 4000000, maxIterations: 512, maxBacktracks: 48 });
export type ScientificControl = Readonly<{ deadlineMs?: number; signal?: AbortSignal; shouldCancel?: () => boolean }>;
export type ScientificBudget = Readonly<{ maxEvaluations?: number; maxWork?: number }>;
export type ScientificStopStatus = "invalid" | "unsupported" | "unconverged" | "limit" | "cancelled";
export class ScientificStop extends Error {
  readonly status: ScientificStopStatus;
  constructor(status: ScientificStopStatus, message: string) { super(message); this.status = status; }
}
export const stop = (status: ScientificStopStatus, message: string): never => { throw new ScientificStop(status, message); };
export const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
export const checked = (x: number) => finite(x) ? x : stop("unconverged", "non-finite-arithmetic");
export function positive(x: unknown, fallback: number, label: string) {
  const v = x === undefined ? fallback : x;
  return finite(v) && v > 0 ? v : stop("invalid", "invalid-" + label);
}
export function cap(x: unknown, fallback: number, maximum: number, label: string) {
  const v = x === undefined ? fallback : x;
  return finite(v) && Number.isSafeInteger(v) && v > 0 && v <= maximum ? v : stop("invalid", "invalid-" + label);
}
export function dense(input: unknown, max: number): unknown[] {
  if (!Array.isArray(input) || Object.getPrototypeOf(input) !== Array.prototype || !input.length || input.length > max ||
      Reflect.ownKeys(input).length !== input.length + 1) return stop("invalid", "expected-bounded-dense-array");
  return Array.from({length:input.length},(_,i)=>{
    const d=Object.getOwnPropertyDescriptor(input,String(i));
    if(!d||!("value" in d))return stop("invalid","expected-data-element");return d.value;
  });
}
export function ids(input: unknown) {
  const result=dense(input,MATHEMATICAL_SCIENTIFIC_LIMITS.maxDimension).map(v=>typeof v==="string"&&v.length>0&&v.length<=128?v:stop("invalid","invalid-symbol-id"));
  if(new Set(result).size!==result.length)stop("invalid","duplicate-symbol-id");return result;
}
export function numbers(input: unknown) {
  return dense(input,MATHEMATICAL_SCIENTIFIC_LIMITS.maxDimension).map(v=>finite(v)?v:stop("invalid","non-finite-coordinate"));
}
export function parameters(input: unknown, reserved: readonly string[]) {
  const source=input===undefined?{}:input;
  if(!source||typeof source!=="object"||Array.isArray(source)||![Object.prototype,null].includes(Object.getPrototypeOf(source)))return stop("invalid","invalid-parameter-record");
  const out:Record<string,number>=Object.create(null),keys=Reflect.ownKeys(source);
  if(keys.length>128)stop("invalid","parameter-limit");
  for(const key of keys){
    if(typeof key!=="string"||reserved.includes(key))return stop("invalid","invalid-parameter-id");
    const d=Object.getOwnPropertyDescriptor(source,key);
    if(!d||!("value"in d)||!finite(d.value))return stop("invalid","invalid-parameter-binding");
    out[key]=d.value;
  }
  return out;
}
export function bind(base:Readonly<Record<string,number>>, names:readonly string[], values:readonly number[]) {
  const out=Object.assign(Object.create(null),base) as Record<string,number>;
  names.forEach((id,i)=>{out[id]=values[i]!;});return out;
}
export function compileReal(ast: MathematicalAst, assumptions?: unknown): MathematicalNumericPlan {
  try{return compileMathematicalNumericExpression(ast,{domain:"real",assumptions});}
  catch(e){const code=(e as {code?:unknown})?.code;return stop(code==="unsupported"?"unsupported":code==="limit"?"limit":"invalid",e instanceof Error?e.message:"invalid-expression");}
}
export function scientificBudget(options:ScientificBudget,control:ScientificControl){
  const maxEvaluations=cap(options.maxEvaluations,16384,MATHEMATICAL_SCIENTIFIC_LIMITS.maxEvaluations,"evaluation-budget");
  const maxWork=cap(options.maxWork,1000000,MATHEMATICAL_SCIENTIFIC_LIMITS.maxWork,"work-budget");
  const deadline=control.deadlineMs===undefined?Infinity:control.deadlineMs;
  if(!finite(deadline)&&deadline!==Infinity)stop("invalid","invalid-deadline");
  let evaluations=0,work=0;
  const check=()=>{
    if(control.signal?.aborted||control.shouldCancel?.())stop("cancelled","cancelled");
    if(Date.now()>deadline)stop("limit","deadline");
  };
  return {
    check, deadline, signal:control.signal, limits:{maxEvaluations,maxWork},
    remaining:()=>maxWork-work,
    startEvaluation(){check();if(evaluations>=maxEvaluations||work>=maxWork)stop("limit","evaluation-or-work-budget");evaluations++;},
    consume(n:number){if(!Number.isSafeInteger(n)||n<0||work+n>maxWork)stop("limit","work-budget");work+=n;check();},
    usage:()=>({evaluations,work}),
    evaluationBudget:()=>({maxOperations:Math.min(MATHEMATICAL_NUMERIC_LIMITS.maxOperations,maxWork-work),deadlineMs:deadline}),
  };
}
export type ScientificMeter=ReturnType<typeof scientificBudget>;
export function statusOf(e:unknown):ScientificStop {return e instanceof ScientificStop?e:new ScientificStop("invalid","invalid-request");}
