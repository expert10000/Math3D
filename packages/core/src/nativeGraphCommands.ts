import {parseMathematicalExpression} from "./mathematicalParser";
import {compileMathematicalNumericExpression} from "./mathematicalNumericEvaluator";
import {heads,starts,constant,formula,items} from "./nativePlotSyntax";

export type GraphCommandPoint=readonly [number,number];
export type NativeCurveLayer={
  kind:"Plot"|"ParametricPlot";variable:string;min:number;max:number;
  expressions:readonly [string,string];
};
type Style={color?:string;opacity?:number};
export type NativePrimitive=Style&(
  | {kind:"Point"|"Line"|"Polygon"|"ListPlot"|"ListLinePlot";points:GraphCommandPoint[]}
  | {kind:"Circle";center:GraphCommandPoint;radius:number}
);
export type NativeGraphLayer=NativeCurveLayer|NativePrimitive;
type Control=ReturnType<typeof interval>&{value:number};
export type NativeGraphPlot={kind:"Graphics";source:string;layers:NativeGraphLayer[];plotRange?:readonly [number,number];plotPoints?:number;control?:Control};
export const graphExamples=[
  "Plot[{Sin[x],Cos[x]},{x,0,2 Pi}]",
  "ParametricPlot[{Cos[t],Sin[2 t]},{t,0,2 Pi}]",
  "ListPlot[{{1,2},{2,1},{3,4},{4,3}}]",
  "Graphics[{Circle[],RGBColor[0,1/2,1],Opacity[2/3],Polygon[{{0,1},{-1,0},{1,0}}]}]",
  "Show[Graphics[Circle[]],Graphics[Point[{0,0}]]]",
  "Manipulate[Plot[{Sin[a x],Cos[a x]},{x,0,2 Pi}],{a,1,4}]"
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

function curves(tokens:string[],control?:Control):NativeCurveLayer[]{
  const kind=tokens[0];
  if(kind!=="Plot"&&kind!=="ParametricPlot")throw Error("Expected a curve.");
  const [body,range]=items(tokens.slice(1),"[",2),domain=interval(range);
  if(control?.variable===domain.variable)throw Error("Use distinct control and curve variables.");
  const names=[domain.variable],bindings=["x"];
  if(control){names.push(control.variable);bindings.push("("+control.value+")");}
  const coordinate=(row:string[])=>formula(row,names,bindings).replaceAll("log(","ln(");
  if(kind==="ParametricPlot"){
    const [x,y]=items(body,"{",2);
    return [{kind,...domain,expressions:[coordinate(x),coordinate(y)]}];
  }
  return (body[0]==="{"?items(body,"{"):[body]).map(row=>({kind,...domain,expressions:["x",coordinate(row)]}));
}

function point(tokens:string[]):GraphCommandPoint{
  const [x,y]=items(tokens,"{",2);
  return [constant(x),constant(y)];
}
function unit(tokens:string[]){
  const value=constant(tokens);
  if(value<0||value>1)throw Error("Use color and opacity values from 0 to 1.");
  return value;
}
function graphics(tokens:string[]):NativePrimitive[]{
  const layers:NativePrimitive[]=[];
  function group(row:string[],style:Style){
    if(row[0]==="{"){
      const local={...style};
      for(const child of items(row,"{"))group(child,local);
      return;
    }
    const kind=row[0],args=row.slice(1);
    if(kind==="RGBColor"){
      style.color="#"+items(args,"[",3).map(unit).map(c=>Math.round(c*255).toString(16).padStart(2,"0")).join("");
    }else if(kind==="Opacity"){
      style.opacity=unit(items(args,"[",1)[0]);
    }else if(kind==="Circle"){
      const values=args.length===2&&args[0]==="["&&args[1]==="]"?[]:items(args,"[");
      const center:GraphCommandPoint=values.length?point(values[0]):[0,0];
      const radius=values.length>1?constant(values[1]):1;
      if(values.length>2||!(radius>0))throw Error("Use Circle[], a center or a center and positive radius.");
      layers.push({...style,kind,center,radius});
    }else if(kind==="Point"||kind==="Line"||kind==="Polygon"){
      const [coords]=items(args,"[",1);
      const points=kind==="Point"&&coords[1]!=="{"?[point(coords)]:items(coords,"{").map(point);
      if(points.length<(kind==="Polygon"?3:kind==="Line"?2:1))throw Error("Too few vertices.");
      layers.push({...style,kind,points});
    }else throw Error("Unsupported graphics primitive.");
  }
  group(items(tokens.slice(1),"[",1)[0],{});
  if(!layers.length)throw Error("Add a drawable primitive.");
  return layers;
}
function layersFor(tokens:string[],control?:Control):NativeGraphLayer[]{
  const kind=tokens[0];
  if(kind==="Show")return items(tokens.slice(1),"[").flatMap(part=>layersFor(part,control));
  if(kind==="Graphics")return graphics(tokens);
  if(kind==="ListPlot"||kind==="ListLinePlot"){
    const [body]=items(tokens.slice(1),"[",1),values=items(body,"{");
    const points=values[0][0]==="{"?values.map(point):values.map((v,i):GraphCommandPoint=>[i+1,constant(v)]);
    return [{kind,points}];
  }
  return curves(tokens,control);
}

export function runGraphCommand(source:string,value?:number):NativeGraphPlot{
  if(typeof source!=="string"||source.length>1024)throw Error("Use at most 1024 characters.");
  const tokens=source.match(/[A-Za-z][A-Za-z0-9]*|\d+(?:\.\d+)?|\.\d+|[^\s]/g)??[];
  if(tokens.length>256)throw Error("Graph command exceeds 256 tokens.");
  let body:string[]=tokens,control:Control|undefined;
  if(tokens[0]==="Manipulate"){
    const [expression,slider]=items(tokens.slice(1),"[",2);
    const limits=interval(slider);
    control={...limits,value:value??limits.min};
    if(!Number.isFinite(control.value)||control.value<limits.min||control.value>limits.max)
      throw Error("Control outside its range.");
    if(!expression.includes(limits.variable))throw Error("Use the control in a curve formula.");
    body=expression;
  }else if(value!==undefined)throw Error("Expected a Manipulate command.");
  const layers=layersFor(body,control);
  if(layers.length>12)throw Error("Use at most 12 layers.");
  for(const layer of layers)if("expressions" in layer)prepareNativeCurve(layer);
  return {kind:"Graphics",source,layers,...(control?{control}:{})};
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
  /** Adaptive display sampling only. Independent probes use the original plan.
   * A shifted chord test catches periodic aliases even when the midpoint agrees.
   * A gap is preferable to a connecting line across an unresolved interval. */
  function sample(steps=160, maxEvaluations=24576, signal?:AbortSignal){
    if(!Number.isInteger(steps)||steps<4||steps>512)throw Error("Use 4 to 512 intervals.");
    if(!Number.isInteger(maxEvaluations)||maxEvaluations<1||maxEvaluations>24576)
      throw Error("Use 1 to 24576 preview evaluations.");
    const segments:GraphCommandPoint[][]=[];
    const unresolved:Array<readonly [number,number]>=[];
    let active:GraphCommandPoint[]|undefined,missing=0,breaks=0,evaluations=0;
    function read(t:number){
      if(signal?.aborted)throw Error("Curve sampling cancelled.");
      if(evaluations>=maxEvaluations)return undefined;
      evaluations++;
      const p=position(t);
      if(!p)missing++;
      return p;
    }
    const deviates=(a:GraphCommandPoint,b:GraphCommandPoint,p:GraphCommandPoint,f:number)=>
      [0,1].some(i=>Math.abs(p[i]-((1-f)*a[i]+f*b[i])) >
        .015*Math.max(1,Math.abs(a[i]),Math.abs(b[i]),Math.abs(p[i])));
    function span(l:number,r:number,a:GraphCommandPoint,b:GraphCommandPoint,depth:number){
      const m=l/2+r/2;
      if(m<=l||m>=r){unresolved.push([l,r]);active=undefined;return;}
      const mid=read(m);
      const shift=(3-Math.sqrt(5))/2;
      // Recheck flat-looking descendants too. A period can alias on
      // several consecutive dyadic grids.
      const shifted=depth===0 || !!mid && [0,1].every(i=>
        Math.max(Math.abs(a[i]-mid[i]),Math.abs(b[i]-mid[i])) < 1e-10 || (i===0 && layer.kind==="Plot"));
      const extra=shifted && mid ? read(l+(r-l)*shift) : mid;
      if(mid===undefined||extra===undefined){unresolved.push([l,r]);active=undefined;return;}
      if(!mid||!extra){breaks++;active=undefined;return;}
      if(deviates(a,b,mid,.5)||(shifted&&deviates(a,b,extra,shift))){
        if(depth<10){
          span(l,m,a,mid,depth+1);
          span(m,r,mid,b,depth+1);
          return;
        }
        // A non-contracting sign jump is a suspected pole. Keep unresolved
        // smooth structure distinct from invalid expression samples.
        if([0,1].some(i=>a[i]*b[i]<0&&Math.abs(mid[i])>Math.max(Math.abs(a[i]),Math.abs(b[i]))))breaks++;
        else unresolved.push([l,r]);
        active=undefined;
        return;
      }
      if(!active){active=[a];segments.push(active);}
      active.push(b);
    }
    let left=layer.min,a=read(left);
    for(let i=1;i<=steps;i++){
      const right=i===steps?layer.max:layer.min+(layer.max-layer.min)*(i/steps);
      const b=read(right);
      if(b===undefined){unresolved.push([left,layer.max]);break;}
      if(a&&b)span(left,right,a,b,0);
      else active=undefined;
      a=b;left=right;
    }
    return {segments,missing,breaks,unresolved,evaluations};
  }
  return {probe,sample};
}
