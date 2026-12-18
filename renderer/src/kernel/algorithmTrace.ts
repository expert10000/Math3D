import { createMathematicalDerivation, verifyMathematicalDerivation, makeExactInteger,
  parseMathematicalExpression, formatMathematicalExpression, type MathematicalDerivation } from "@math3d/core";

export const algorithms = ["differentiate","simplify","expand","factor","integrate","solve"] as const;
export type Algorithm = typeof algorithms[number];
export function traceAlgorithm(text:string, method:Algorithm, domain:"real"|"positive") {
  if(text.length>2048) throw Error("Expression too long");
  const parsed=parseMathematicalExpression(text,[{id:"x",name:"x"}]);
  if(!parsed.ok) throw Error(parsed.diagnostic.message);
  const input=parsed.ast, variableId="x";
  const assumptions=domain==="real" ? [{kind:"domain",symbolId:"x",domain:"real"}] :
    [{kind:"comparison",symbolId:"x",relation:"gt",value:makeExactInteger("0")}];
  const recipe=method==="differentiate"?{kind:method,input,variableId,simplify:true,assumptions}:
    method==="simplify"?{kind:method,input,assumptions}:
    method==="expand"?{kind:"polynomial-expand",input,variableId,domain:"Q"}:
    method==="solve"?{kind:method,input,variableId,domain:"real"}:{kind:method,input,variableId};
  return createMathematicalDerivation(recipe,{maxSteps:80,maxBytes:262144});
}
export function replay(trace:MathematicalDerivation) {
  const result=verifyMathematicalDerivation(trace);
  return result.status+" · "+result.message;
}
export function stageText(value:unknown) {
  try { return formatMathematicalExpression(value); }
  catch { return JSON.stringify(value,null,2); }
}
