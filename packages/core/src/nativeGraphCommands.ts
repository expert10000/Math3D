import {parseMathematicalExpression} from "./mathematicalParser";
import {compileMathematicalNumericExpression} from "./mathematicalNumericEvaluator";
import {heads,starts,constant,formula,items} from "./nativePlotSyntax";

export type GraphCommandPoint=readonly [number,number];
export type NativeCurveLayer={
  kind:"Plot"|"ParametricPlot";variable:string;min:number;max:number;
  expressions:readonly [string,string];
};
export type NativeGraphPlot={kind:"Graphics";source:string;layers:NativeCurveLayer[]};
export const graphExamples=[
  "Plot[{Sin[x],Cos[x]},{x,0,2 Pi}]",
  "ParametricPlot[{Cos[t],Sin[2 t]},{t,0,2 Pi}]"
] as const;

function planFor(expression:string){
  const parsed=parseMathematicalExpression(expression,[{id:"x",name:"x"}]);
  if(!parsed.ok)throw Error(parsed.diagnostic.message);
  return compileMathematicalNumericExpression(parsed.ast);
}

function interval(tokens:string[]){
  const [symbol,a,b]=items(tokens,"{",3),name=symbol[0];
  if(symbol.length!==1||!starts.test(name)||heads.has(name)||["Pi","E","I"].includes(name))
    throw Error("Use a free parameter symbol.");
  const min=constant(a),max=constant(b);
  if(!(min<max)||!Number.isFinite(max-min))throw Error("Use increasing finite bounds.");
  return {variable:name,min,max};
}

function curves(tokens:string[]):NativeCurveLayer[]{
  const kind=tokens[0];
  if(kind!=="Plot"&&kind!=="ParametricPlot")throw Error("Expected a curve.");
  const [body,range]=items(tokens.slice(1),"[",2),domain=interval(range);
  const coordinate=(row:string[])=>formula(row,[domain.variable],["x"]).replaceAll("log(","ln(");
  if(kind==="ParametricPlot"){
    const [x,y]=items(body,"{",2);
    return [{kind,...domain,expressions:[coordinate(x),coordinate(y)]}];
  }
  return (body[0]==="{"?items(body,"{"):[body]).map(row=>({kind,...domain,expressions:["x",coordinate(row)]}));
}

export function runGraphCommand(source:string):NativeGraphPlot{
  if(typeof source!=="string"||source.length>1024)throw Error("Use at most 1024 characters.");
  const tokens=source.match(/[A-Za-z][A-Za-z0-9]*|\d+(?:\.\d+)?|\.\d+|[^\s]/g)??[];
  if(tokens.length>256)throw Error("Graph command exceeds 256 tokens.");
  const layers=curves(tokens);
  if(layers.length>12)throw Error("Use at most 12 layers.");
  for(const layer of layers)prepareNativeCurve(layer);
  return {kind:"Graphics",source,layers};
}

/** Keep compiled plans out of the serializable command result. A valid point
 * can have an undefined derivative, e.g. Abs at the origin. */
export function prepareNativeCurve(layer:NativeCurveLayer){
  const plans=layer.expressions.map(planFor);
  function position(x:number):GraphCommandPoint|null{
    if(!Number.isFinite(x)||x<layer.min||x>layer.max)throw Error("Outside the curve interval.");
    const [a,b]=plans.map(plan=>plan.evaluate({x}).value);
    return typeof a==="number"&&typeof b==="number"&&Number.isFinite(a)&&Number.isFinite(b)?[a,b]:null;
  }
  function probe(x:number){
    const point=position(x);
    const [a,b]=point?plans.map(plan=>plan.differentiate({x},["x"]).gradient?.[0]):[];
    const tangent:GraphCommandPoint|null=a!==undefined&&b!==undefined?[a,b]:null;
    return {point,tangent};
  }
  function sample(steps=160){
    if(!Number.isInteger(steps)||steps<4||steps>512)throw Error("Use 4 to 512 intervals.");
    const segments:GraphCommandPoint[][]=[];
    let active:GraphCommandPoint[]|undefined,missing=0,breaks=0;
    for(let i=0;i<=steps;i++){
      const t=i===steps?layer.max:layer.min+(layer.max-layer.min)*(i/steps);
      const p=position(t);
      if(!p){missing++;active=undefined;continue;}
      if(active){
        const a=active[active.length-1],mid=position(layer.min+(layer.max-layer.min)*((i-.5)/steps));
        // A midpoint far outside the chord often signals a pole between samples.
        if(!mid||Math.hypot(mid[0]-a[0]/2-p[0]/2,mid[1]-a[1]/2-p[1]/2)>
          2*Math.hypot(p[0]-a[0],p[1]-a[1])+1e-8){active=undefined;breaks++;}
      }
      if(!active){active=[];segments.push(active);}
      active.push(p);
    }
    return {segments,missing,breaks};
  }
  return {probe,sample};
}
