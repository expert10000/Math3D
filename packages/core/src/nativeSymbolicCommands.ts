import {mathematicalPolynomialFromAst,mathematicalPolynomialToAst} from "./mathematicalPolynomial";
import {type MathematicalAst,type MathematicalNode} from "./mathematicalAst";
import {createMathematicalAssumptions} from "./mathematicalAssumptions";
import {differentiateMathematicalExpression} from "./mathematicalDifferentiation";
import {parseMathematicalExpression} from "./mathematicalParser";
import {evaluateMathematicalNumericExpression} from "./mathematicalNumericEvaluator";
import {formula,items} from "./nativePlotSyntax";

export type NativeSymbolicValue={
  kind:"Symbolic";source:string;head:string;input:string;expression:MathematicalAst;display:string;
  order:number;rules:readonly string[];work:number;
};
function print(node:MathematicalNode,outer=0):string{
  const wrap=(s:string,p:number)=>outer>p?"("+s+")":s;
  switch(node.kind){
    case "integer":return node.value.startsWith("-")?wrap(node.value,2):node.value;
    case "rational":return node.denominator==="1"?wrap(node.numerator,2):wrap(node.numerator+"/"+node.denominator,2);
    case "symbol":return node.id;
    case "constant":return node.name==="pi"?"Pi":node.name.toUpperCase();
    case "negate":return wrap("-"+print(node.operand,3),2);
    case "divide":return wrap(print(node.numerator,2)+"/"+print(node.denominator,3),2);
    case "power":return wrap(print(node.base,4)+"^"+print(node.exponent,3),3);
    case "add":return wrap(node.args.map(n=>print(n,1)).join("+").replaceAll("+-","-"),1);
    case "multiply":return wrap(node.args.map(n=>print(n,2)).join("*"),2);
    case "call":return (node.name==="ln"?"Log":node.name[0].toUpperCase()+node.name.slice(1))+
      "["+node.args.map(n=>print(n)).join(",")+"]";
    default:throw Error("Expected an exact scalar expression.");
  }
}

export function probeSymbolic(value:NativeSymbolicValue,x:number){
  if(!Number.isFinite(x))throw Error("Use a finite real point.");
  const answer=evaluateMathematicalNumericExpression(value.expression,{x}).value;
  if(typeof answer!=="number"||!Number.isFinite(answer))throw Error("Outside the real domain.");
  return answer;
}

export function runSymbolicCommand(source:string):NativeSymbolicValue{
  if(typeof source!=="string"||source.length>1024)throw Error("Use at most 1024 characters.");
  const [head,...rest]=source.match(/[A-Za-z][A-Za-z0-9]*|\d+|[^\s]/g)??[];
  if(rest.length>255)throw Error("Command exceeds 256 tokens.");
  const [body,binder]=items(rest,"[",head==="Expand"?1:2);
  if(body.includes("."))throw Error("Use exact integers or fractions.");
  const input=formula(body,["x"],["x"]).replaceAll("log(","ln(");
  const parsed=parseMathematicalExpression(input,[{id:"x",name:"x"}]);
  if(!parsed.ok)throw Error(parsed.diagnostic.message);
  const ast=parsed.ast;
  function value(expression:MathematicalAst,work:number,rules:string[],order=0):NativeSymbolicValue{
    return {kind:"Symbolic",source,head,input,expression,display:print(expression.root),work,rules,order};
  }
  if(head==="Expand"){
    const converted=mathematicalPolynomialFromAst(ast,"x","Q");
    if(!converted.polynomial)throw Error(converted.message);
    return value(mathematicalPolynomialToAst(converted.polynomial),converted.work,["collect rational coefficients"]);
  }
  if(head!=="D")throw Error("Expected a supported symbolic head.");
  const match=/^(?:x|\{x,([1-4])\})$/.exec(binder.join(""));
  if(!match)throw Error("Use x or {x,n} with order 1 to 4.");
  const order=Number(match[1]??1);
  const context=createMathematicalAssumptions(ast,[{kind:"domain",symbolId:"x",domain:"real"}]);
  const result=differentiateMathematicalExpression(ast,"x",{context,order,maxWork:8192,maxTraceChars:65536});
  if(!result.derivative||result.status!=="value")throw Error("D · "+result.status+". Use a smooth expression on the real line.");
  return value(result.derivative,result.work,[...new Set(result.rules.map(r=>r.ruleId))],order);
}
