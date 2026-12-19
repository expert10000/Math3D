import {canonicalJsonStringify as json,requireBoundedMathData} from "@math3d/core";

const profile={variable:"x",order:"ascending",embedding:"canonical prime subfield",prime:5,
  rational:[[-1,1],[1,1],[1,0,1]],finite:[[1,1],[2,1],[3,1],[4,1]],arithmetic:[2,2,2]};
const sorted=(rows:number[][])=>[...rows].sort((a,b)=>a.length-b.length||a[0]-b[0]);
function normalize(raw:unknown){
  requireBoundedMathData(raw);
  const x=raw as typeof profile;
  for(const [key,mod] of [["rational",0],["finite",5]] as const){
    const factors=x[key];
    if(!Array.isArray(factors)||factors.length!==profile[key].length||factors.some(row=>!Array.isArray(row)||
      row.length<2||row.length>3||row.some(c=>!Number.isInteger(c)||c< (mod?0:-4)||c>4)))
      throw Error("Invalid factor presentation.");
    let product=[1];
    for(const f of factors){
      const next=Array<number>(product.length+f.length-1).fill(0);
      product.forEach((v,i)=>f.forEach((w,j)=>{next[i+j]+=v*w;}));
      product=mod?next.map(c=>c%mod):next;
    }
    if(json(product)!==json([mod-1,0,0,0,1]))throw Error("Factor product mismatch.");
  }
  const normalized={...x,rational:sorted(x.rational),finite:sorted(x.finite)};
  if(json(normalized)!==json(profile))throw Error("Wrong domain, embedding, factors or field arithmetic.");
  return normalized;
}
export function compareFactorDomains(wolfram:unknown,sage:unknown){
  const left=normalize(wolfram),right=normalize(sage);
  if(json(left)!==json(right))throw Error("Wolfram and Sage disagree.");
  return {wolfram:left,sage:right,reconstructed:true};
}
