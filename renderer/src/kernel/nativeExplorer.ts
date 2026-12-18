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
