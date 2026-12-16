import type {Graph2DExpressionAst,Graph2DExpressionNode} from "../graph2dExpression";
import type {ImplicitBox} from "./atlasImplicit";

export type AtlasFieldInterval=readonly [number,number];
type Node=Graph2DExpressionNode;
type Jet={value:AtlasFieldInterval;gradient:readonly AtlasFieldInterval[]};
const zero:AtlasFieldInterval=[0,0],one:AtlasFieldInterval=[1,1];
const axes=["x","y","z"],constants:Readonly<Record<string,number>>={pi:Math.PI,e:Math.E,tau:2*Math.PI};
function exponent(n:Node):number|null{
  const v=n.kind==="number"?n.value:n.kind==="unary"&&n.operand.kind==="number"?(n.operator==="-"?-1:1)*n.operand.value:NaN;
  return Number.isInteger(v)&&Math.abs(v)<=16?v:null;
}
export function supportsAdaptiveImplicitAst(ast:Graph2DExpressionAst):boolean{
  const walk=(n:Node):boolean=>n.kind==="number"||(n.kind==="symbol"&&(axes.includes(n.name)||Object.hasOwn(constants,n.name)))||
    (n.kind==="unary"&&walk(n.operand))||(n.kind==="binary"&&walk(n.left)&&(n.operator==="^"?exponent(n.right)!==null:walk(n.right)));
  return walk(ast.root);
}
/** Directed next-representable outward enclosure for IEEE-754 basic operations.
 * Literals and constants refer to their stored binary64 approximations. */
const bits=new DataView(new ArrayBuffer(8));
function next(x:number,up:boolean):number{
  if(!Number.isFinite(x))throw Error("Nonfinite interval");
  if(x===0)return up?Number.MIN_VALUE:-Number.MIN_VALUE;
  bits.setFloat64(0,x);const b=bits.getBigUint64(0);bits.setBigUint64(0,(x>0)===up?b+1n:b-1n);
  const y=bits.getFloat64(0);if(!Number.isFinite(y))throw Error("Interval overflow");return y;
}
function pad(lo:number,hi:number):AtlasFieldInterval{return [next(lo,false),next(hi,true)];}
export const intervalContainsZero=(a:AtlasFieldInterval)=>a[0]<=0&&a[1]>=0;
const neg=(a:AtlasFieldInterval):AtlasFieldInterval=>[-a[1],-a[0]];
const add=(a:AtlasFieldInterval,b:AtlasFieldInterval)=>pad(a[0]+b[0],a[1]+b[1]);
const sub=(a:AtlasFieldInterval,b:AtlasFieldInterval)=>add(a,neg(b));
function mul(a:AtlasFieldInterval,b:AtlasFieldInterval):AtlasFieldInterval{
  if(a[0]===0&&a[1]===0||b[0]===0&&b[1]===0)return zero;
  const p=[a[0]*b[0],a[0]*b[1],a[1]*b[0],a[1]*b[1]];
  return pad(Math.min(...p),Math.max(...p));
}
function div(a:AtlasFieldInterval,b:AtlasFieldInterval):AtlasFieldInterval{
  if(intervalContainsZero(b))throw Error("Possible denominator zero");
  return mul(a,pad(1/b[1],1/b[0]));
}
function pow(a:AtlasFieldInterval,n:number):AtlasFieldInterval{
  if(n===0)return one;
  if(n<0)return div(one,pow(a,-n));
  const pointPower=(x:number)=>{let r:AtlasFieldInterval=one;for(let i=0;i<n;i++)r=mul(r,[x,x]);return r;};
  const l=pointPower(a[0]),h=pointPower(a[1]);
  return n%2?[l[0],h[1]]:[intervalContainsZero(a)?0:Math.max(0,Math.min(l[0],h[0])),Math.max(l[1],h[1])];
}
/** Bound F and optionally its gradient on a box via interval forward differentiation.
 * A null result is a domain/overflow risk, never an empty-cell certificate. */
export function encloseAtlasImplicit(ast:Graph2DExpressionAst,bounds:ImplicitBox,withGradient=false):Jet|null{
  const constant=(v:number):Jet=>({value:[v,v],gradient:withGradient?[zero,zero,zero]:[]});
  const walk=(n:Node):Jet=>{
    if(n.kind==="number")return constant(n.value);
    if(n.kind==="symbol"){
      const i=axes.indexOf(n.name);
      if(i<0){if(!Object.hasOwn(constants,n.name))throw Error("Unknown symbol");return constant(constants[n.name]!);}
      return {value:[bounds[2*i]!,bounds[2*i+1]!],gradient:withGradient?axes.map((_,j)=>i===j?one:zero):[]};
    }
    if(n.kind==="unary"){
      const a=walk(n.operand);return n.operator==="+"?a:{value:neg(a.value),gradient:a.gradient.map(neg)};
    }
    if(n.kind!=="binary")throw Error("Unsupported interval expression");
    const a=walk(n.left);
    if(n.operator==="^"){
      const k=exponent(n.right);if(k===null)throw Error("Unsupported exponent");
      const value=pow(a.value,k);
      return {value,gradient:a.gradient.map(d=>k===0?zero:mul(mul([k,k],pow(a.value,k-1)),d))};
    }
    const b=walk(n.right);
    switch(n.operator){
      case "+":return {value:add(a.value,b.value),gradient:a.gradient.map((d,i)=>add(d,b.gradient[i]!))};
      case "-":return {value:sub(a.value,b.value),gradient:a.gradient.map((d,i)=>sub(d,b.gradient[i]!))};
      case "*":return {value:mul(a.value,b.value),gradient:a.gradient.map((d,i)=>add(mul(d,b.value),mul(a.value,b.gradient[i]!)))};
      case "/":return {value:div(a.value,b.value),gradient:a.gradient.map((d,i)=>div(sub(mul(d,b.value),mul(a.value,b.gradient[i]!)),pow(b.value,2)))};
    }
  };
  try{return walk(ast.root);}catch{return null;}
}
