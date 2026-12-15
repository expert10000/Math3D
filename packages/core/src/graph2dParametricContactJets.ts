import { parametricDot, type BoundedParametricEvaluator, type ParametricPoint, type ParametricJetOrder } from "./graph2dParametricJets";
/** Derivatives of the normal graph w(u) over a fixed tangent projection u.
 * Compose truncated Taylor series Y(h) = sum b[k] X(h)^k, b[k] = w^(k)/k!.
 * No finite-difference promotion of high-order contacts. */
export function parametricNormalGraphJets(e:BoundedParametricEvaluator,t:number,direction:ParametricPoint,order:2|3|4):readonly number[]|null {
  const normal={x:-direction.y,y:direction.x},fact=[1,1,2,6,24],x=[0],y=[0];
  for(let k=1;k<=order;k++){
    const j=e.jet(t,k as ParametricJetOrder);if(!j.value||j.method!=="symbolic-rules")return null;
    x[k]=parametricDot(direction,j.value)/fact[k]!;y[k]=parametricDot(normal,j.value)/fact[k]!;
  }
  if(!Number.isFinite(x[1])||x[1]===0)return null;
  const powers:number[][]=[[1,...Array<number>(order).fill(0)],x];
  for(let j=2;j<=order;j++){
    const coefficients=Array<number>(order+1).fill(0);
    for(let k=1;k<=order;k++)for(let i=1;i<=k;i++)coefficients[k]!+=x[i]!*powers[j-1]![k-i]!;
    powers.push(coefficients);
  }
  const b=[0];for(let k=1;k<=order;k++){
    let sum=0;for(let j=1;j<k;j++)sum+=b[j]!*powers[j]![k]!;
    b[k]=(y[k]!-sum)/powers[k]![k]!;
    if(!Number.isFinite(b[k]))return null;
  }
  return b.map((v,k)=>v*fact[k]!);
}
