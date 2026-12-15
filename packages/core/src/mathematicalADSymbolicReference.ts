import { validateMathematicalAst } from "./mathematicalAst";
import { createMathematicalAssumptions } from "./mathematicalAssumptions";
import { differentiateMathematicalExpression } from "./mathematicalDifferentiation";
import { compileMathematicalNumericExpression, type MathematicalNumericValue, type MathematicalADResult, type MathematicalADBudget } from "./mathematicalNumericEvaluator";

export type MathematicalADSymbolicReference = Readonly<{
  status: "compared" | "unavailable"; reason: string; automatic: MathematicalADResult | null;
  symbolicGradient: readonly number[] | null; maximumAbsoluteDifference: number | null; symbolicWork: number;
}>;
/** B03 reference for gradients with unconditional, completed symbolic derivatives.
 * Numerical evaluation of those derivatives is not an exact numerical comparison.
 */
export function compareMathematicalADWithSymbolic(input: unknown, bindings: Readonly<Record<string,MathematicalNumericValue>>,
  variables: readonly string[], assumptions: unknown = [], budget: MathematicalADBudget = {}): MathematicalADSymbolicReference {
  let automatic: MathematicalADResult | null=null, symbolicWork=0;
  const unavailable=(reason:string):MathematicalADSymbolicReference=>({status:"unavailable",reason,automatic,symbolicGradient:null,maximumAbsoluteDifference:null,symbolicWork});
  try {
    const ast=validateMathematicalAst(input), given=createMathematicalAssumptions(ast,assumptions);
    const context=createMathematicalAssumptions(ast,[...given.assumptions,...ast.symbols.map(s=>({kind:"domain",symbolId:s.id,domain:"real"}))]);
    automatic=compileMathematicalNumericExpression(ast,{assumptions:context.assumptions}).differentiate(bindings,variables,budget);
    if(automatic.status!=="value")return unavailable("automatic-"+automatic.diagnostic.code);
    const gradient:number[]=[];
    for(const id of automatic.variables){
      if(budget.signal?.aborted || (budget.deadlineMs!==undefined&&Date.now()>budget.deadlineMs))return unavailable("cancelled-or-deadline");
      const remaining=100000-symbolicWork;if(remaining<=0)return unavailable("symbolic-work-budget");
      const d=differentiateMathematicalExpression(ast,id,{context,maxWork:Math.min(remaining,20000),maxTraceChars:262144});
      symbolicWork+=d.work;
      if(d.status!=="value"||!d.derivative)return unavailable("symbolic-"+d.status);
      const r=compileMathematicalNumericExpression(d.derivative,{assumptions:context.assumptions}).evaluate(bindings,{deadlineMs:budget.deadlineMs});
      if(r.status!=="value"||typeof r.value!=="number")return unavailable("symbolic-evaluation-unavailable");
      gradient.push(r.value);
    }
    const diff=Math.max(...gradient.map((x,i)=>Math.abs(x-automatic!.gradient![i])));
    if(!Number.isFinite(diff))return unavailable("difference-overflow");
    return {status:"compared",reason:"unconditional-B03-gradient",automatic,symbolicGradient:Object.freeze(gradient),maximumAbsoluteDifference:diff,symbolicWork};
  }catch{return unavailable("symbolic-reference-unavailable");}
}
