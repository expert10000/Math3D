import {createExactMathematicalMatrix,rankMathematicalMatrix,exactMathematicalDecimal,numericSvd,
  parseMathematicalExpression} from "@math3d/core";

export function scalar(text:string){
  const n=Number(text);
  if(!text.trim()||!Number.isFinite(n))throw Error("Enter a finite number.");
  return n;
}
export function expression(source:string,variables:string[]){
  const p=parseMathematicalExpression(source,variables.map(id=>({id,name:id})));
  if(!p.ok)throw Error(p.diagnostic.message);
  return p.ast;
}
export function matrixStudy(text:string,threshold:string){
  const rows=text.trim().split(/[;\n]/).map(r=>r.trim().split(/\s+/));
  if(rows.length+rows[0].length>32||rows.some(r=>r.length!==rows[0].length))
    throw Error("Use rectangular rows with at most 32 rows and columns combined.");
  const exact=rows.map(r=>r.map(exactMathematicalDecimal));
  const result=numericSvd(rows.map(r=>r.map(scalar)),{rankTolerance:scalar(threshold)});
  if(!result.decomposition)throw Error(result.reason);
  const rank=rankMathematicalMatrix(createExactMathematicalMatrix(exact));
  return {...result.decomposition,rows:rows.length,columns:rows[0].length,exactRank:rank.rank};
}

import {solveMathematicalOde,type MathematicalOdeMethod} from "@math3d/core";
export const growth={rhs:"y",initial:"1",start:"0",end:"2",step:"0.1",tol:"1e-9",
  method:"adaptive-rk4" as MathematicalOdeMethod,level:"2",direction:1 as -1|0|1};
export const oscillator={...growth,rhs:"v; -y",initial:"1, 0",end:"12.57",level:""};
export function odeStudy(input:typeof growth){
  const functions=input.rhs.split(";"),initialState=input.initial.split(",").map(scalar);
  if(functions.length>2||initialState.length!==functions.length)throw Error("Supply one or two equations with matching initial values.");
  const stateIds=["y","v"].slice(0,functions.length),adaptive=input.method==="adaptive-rk4";
  const tolerance=scalar(input.tol);
  const event=input.level.trim()!==""?{component:0,level:scalar(input.level),direction:input.direction}:undefined;
  if(event&&!adaptive)throw Error("Use adaptive RK4 for terminal events.");
  return solveMathematicalOde({timeId:"t",stateIds,start:scalar(input.start),end:scalar(input.end),initialState,
    rhs:functions.map(s=>expression(s.trim(),["t",...stateIds])),settings:{method:input.method,stepSize:scalar(input.step),
      absoluteTolerance:tolerance,relativeTolerance:tolerance,denseOutput:adaptive,terminalEvent:event,
      maxSteps:1024,maxAttempts:2048,maxWork:1000000,unitOscillatorEnergy:input.rhs.replace(/\s/g,"")==="v;-y"}});
}

import {optimizeMathematicalExpression,type MathematicalOptimizationMethod} from "@math3d/core";
export const boxExample={objective:"(x-3)^2",initial:"0",constrained:true,lower:"0",upper:"2",
  method:"safeguarded-newton" as MathematicalOptimizationMethod,tolerance:"1e-8"};
export function optimizationStudy(input:typeof boxExample){
  const vector=(s:string)=>s.split(",").map(scalar);
  const initialPoint=vector(input.initial);
  if(initialPoint.length>3)throw Error("Choose one to three initial coordinates.");
  const variableIds=["x","y","z"].slice(0,initialPoint.length);
  return optimizeMathematicalExpression({objective:expression(input.objective,variableIds),variableIds,initialPoint,
    bounds:input.constrained?{lower:vector(input.lower),upper:vector(input.upper)}:undefined,
    settings:{method:input.method,gradientTolerance:scalar(input.tolerance),maxIterations:200,maxWork:1000000}});
}
