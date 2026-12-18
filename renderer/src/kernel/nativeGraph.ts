import {compileMathematicalNumericExpression,integrateEmbedded,parseGraph2DExpression,evaluateGraph2DExpression,
  type Graph2DDomain} from "@math3d/core";
import {expression,scalar} from "./nativeExplorer";

export function graphStudy(source:string,domain:Graph2DDomain,from:string,to:string){
  const lower=scalar(from),upper=scalar(to);
  if(lower<domain.min||upper>domain.max||!(lower<upper)||!Number.isFinite(upper-lower))
    throw Error("Choose an increasing interval inside the saved domain.");
  const graph=parseGraph2DExpression(source,["x"]);
  if(!graph.ok)throw Error("Native inspection supports explicit functions of x alone.");
  const ast=expression(source,["x"]),plan=compileMathematicalNumericExpression(ast);
  const samples=Array.from({length:257},(_,i)=>{
    const x=i===256?upper:lower+(upper-lower)*(i/256);
    if((x===domain.min&&!domain.includeMin)||(x===domain.max&&!domain.includeMax))return null;
    const g=evaluateGraph2DExpression(graph.ast,{x}),y=plan.evaluate({x}).value;
    if(!g.ok||typeof y!=="number"||!Number.isFinite(y))return null;
    if(Math.abs(y-g.value)>1e-10*Math.max(1,Math.abs(y),Math.abs(g.value)))throw Error("Graph and Native interpretations differ.");
    return {x,y};
  });
  const result=integrateEmbedded({expression:ast,variable:"x",lower,upper});
  const valid=samples.filter(p=>p!==null);
  const min=Math.min(0,...valid.map(p=>p.y)),max=Math.max(0,...valid.map(p=>p.y));
  const span=max-min||1;
  if(!Number.isFinite(span))throw Error("Display range exceeds binary64.");
  const sy=(v:number)=>148-134*((v-min)/span);
  const baseline=sy(0);
  const canShade=result.status==="converged"&&samples.slice(1,-1).every(Boolean)&&result.frequency*(upper-lower)<=64*Math.PI;
  const lines=canShade?valid.map(p=>[12+316*((p.x-lower)/(upper-lower)),sy(p.y)]):[];
  return {result,lines,baseline,lower,upper,canShade};
}
