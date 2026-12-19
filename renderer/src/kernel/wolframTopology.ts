import {createExactMathematicalMatrix,rankMathematicalMatrix,multiplyMathematicalMatrices,makeExactInteger,
  compareExact,canonicalJsonStringify as json,requireBoundedMathData} from "@math3d/core";

// A fundamental square cut along the diagonal. Subdivide the horizontal loop
// at a second vertex so that the first boundary is nontrivial.
export const torusChain={coefficients:"Q",orientation:"columns:signed-boundary",vertices:["o","p"],
  edges:["a0","a1","b","diagonal"],faces:["lower","upper"],
  d1:[[-1,1,0,0],[1,-1,0,0]],d2:[[1,-1],[1,-1],[1,-1],[-1,1]]};
export function rationalChainRanks(d1:number[][],d2:number[][]){
  const matrix=(a:number[][])=>{
    if(!Array.isArray(a)||!a.length||a.length>16||!a[0]?.length||a[0].length>16||
      a.some(r=>!Array.isArray(r)||r.length!==a[0].length||r.some(x=>!Number.isInteger(x)||Math.abs(x)>1000)))
      throw Error("Invalid bounded chain matrix.");
    return createExactMathematicalMatrix(a.map(row=>row.map(x=>makeExactInteger(String(x)))));
  };
  const a=matrix(d1),b=matrix(d2);
  if(multiplyMathematicalMatrices(a,b).values.some(r=>r.some(x=>compareExact(x,makeExactInteger("0"))!==0)))
    throw Error("Chain condition d1 d2 = 0 failed.");
  const r1=rankMathematicalMatrix(a).rank,r2=rankMathematicalMatrix(b).rank;
  if(r1===null||r2===null)throw Error("Unresolved exact rank.");
  return {ranks:[r1,r2],betti:[d1.length-r1,d2.length-r1-r2,d2[0].length-r2]};
}
export function verifyTorusChain(raw:unknown){
  requireBoundedMathData(raw);
  const x=raw as typeof torusChain;
  if(x.coefficients!=="Q")throw Error("Only rational claims accepted. Integral torsion requires a separate witness.");
  const result=rationalChainRanks(x.d1,x.d2);
  const expected={...torusChain,...result};
  if(json(raw)!==json(expected)||result.betti.join(",")!=="1,2,1")throw Error("Wrong orientation, complex or Betti numbers.");
  return {chain:expected,chainCondition:true,integerClaim:null};
}
