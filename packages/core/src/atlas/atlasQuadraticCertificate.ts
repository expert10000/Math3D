import type {Graph2DExpressionAst,Graph2DExpressionNode} from "../graph2dExpression";
import {atlasImplicitSource} from "./atlasImplicit";
import type {SurfaceDocument} from "../surfaceDocument";
type Q=readonly [bigint,bigint];
const zero:Q=[0n,1n],one:Q=[1n,1n];
function gcd(a:bigint,b:bigint):bigint{a=a<0n?-a:a;b=b<0n?-b:b;while(b)[a,b]=[b,a%b];return a;}
function q(n:bigint,d=1n):Q{if(!d)throw Error("zero denominator");if(d<0n){n=-n;d=-d;}const g=gcd(n,d);n/=g;d/=g;if(n.toString(2).length+d.toString(2).length>4096)throw Error("rational budget");return [n,d];}
const add=(a:Q,b:Q)=>q(a[0]*b[1]+b[0]*a[1],a[1]*b[1]),neg=(a:Q):Q=>[-a[0],a[1]],mul=(a:Q,b:Q)=>q(a[0]*b[0],a[1]*b[1]),div=(a:Q,b:Q)=>q(a[0]*b[1],a[1]*b[0]),sub=(a:Q,b:Q)=>add(a,neg(b));
const isZero=(a:Q)=>a[0]===0n;
const cmp=(a:Q,b:Q)=>a[0]*b[1]-b[0]*a[1];
const str=(a:Q)=>a[1]===1n?String(a[0]):String(a[0])+"/"+String(a[1]);
function exactDouble(x:number):Q{
  if(!Number.isFinite(x))throw Error("nonfinite coordinate");
  const v=new DataView(new ArrayBuffer(8));v.setFloat64(0,x);const bits=v.getBigUint64(0),e=Number((bits>>52n)&2047n),n=((bits&((1n<<52n)-1n))+(e?1n<<52n:0n))*((bits>>63n)?-1n:1n),shift=(e||1)-1023-52;
  return shift>=0?q(n<<BigInt(shift)):q(n,1n<<BigInt(-shift));
}
// Monomial key uses three single-digit exponents and total degree at most eight.
type Poly=Map<string,Q>;const constant=(a:Q):Poly=>new Map([["000",a]]);
const plus=(a:Poly,b:Poly)=>{const r=new Map(a);for(const [k,v] of b)r.set(k,add(r.get(k)??zero,v));return r;};
const scale=(a:Poly,b:Q)=>new Map([...a].map(([k,v])=>[k,mul(v,b)] as const));
function times(a:Poly,b:Poly,maxDegree=2):Poly{
  const res:Poly=new Map();for(const [k,v] of a)for(const [l,w] of b){if(isZero(v)||isZero(w))continue;const ex=[0,1,2].map(i=>Number(k[i])+Number(l[i]));if(ex.reduce((s,t)=>s+t,0)>maxDegree)throw Error("polynomial degree budget");const key=ex.join("");res.set(key,add(res.get(key)??zero,mul(v,w)));}return res;
}
function polynomial(ast:Graph2DExpressionAst,maxDegree=2):Poly{
  let nodes=0;const walk=(n:Graph2DExpressionNode):Poly=>{
    if(++nodes>256)throw Error("node budget");
    if(n.kind==="number"){
      // Stored decimal AST literals are binary64; only integer literals have
      // an unambiguous exact mathematical meaning under the current parser.
      if(!Number.isSafeInteger(n.value))throw Error("noninteger literal");return constant(q(BigInt(n.value)));
    }
    if(n.kind==="symbol"){
      const k=({x:"100",y:"010",z:"001"} as Record<string,string>)[n.name];if(!k)throw Error("nonpolynomial symbol");return new Map([[k,one]]);
    }
    if(n.kind==="unary")return scale(walk(n.operand),n.operator==="-"?[-1n,1n]:one);
    if(n.kind!=="binary")throw Error("nonpolynomial call");
    const a=walk(n.left),b=walk(n.right);
    switch(n.operator){
      case "+":return plus(a,b);case "-":return plus(a,scale(b,[-1n,1n]));case "*":return times(a,b,maxDegree);
      case "/":if([...b].some(([k,v])=>k!=="000"&&!isZero(v)))throw Error("variable denominator");return scale(a,div(one,b.get("000")??zero));
      case "^":{if(n.right.kind!=="number"||!Number.isInteger(n.right.value)||n.right.value<0||n.right.value>maxDegree)throw Error("unsupported exponent");
        let p=constant(one);for(let i=0;i<n.right.value;i++)p=times(p,a,maxDegree);return p;}
    }
  };return walk(ast.root);
}
export type AtlasQuadraticCertificate={status:"isolated"|"excluded"|"unresolved"|"unsupported";method:"exact-rational-quadratic";sourceHash:string;point:readonly [string,string,string]|null;approximatePoint:readonly [number,number,number]|null;fieldAtStationary:string|null;diagnostic:string};
/** Exact rational solution of the affine gradient of a quadratic. A nonsingular
 * Hessian proves uniqueness globally, then F(p)=0 and box containment are exact.
 * Degenerate Hessians are never asserted singular or nonsingular. */
export function certifyAtlasQuadraticSingularity(document:SurfaceDocument):AtlasQuadraticCertificate{
  const base={method:"exact-rational-quadratic" as const,sourceHash:document.identity.structuralHash,point:null,approximatePoint:null,fieldAtStationary:null};
  try{
    const {ast,bounds}=atlasImplicitSource(document),p=polynomial(ast),get=(k:string)=>p.get(k)??zero;
    const g=[get("100"),get("010"),get("001")],H=[[mul([2n,1n],get("200")),get("110"),get("101")],[get("110"),mul([2n,1n],get("020")),get("011")],[get("101"),get("011"),mul([2n,1n],get("002"))]];
    if(H.flat().every(isZero)&&g.some(a=>!isZero(a)))return {...base,status:"excluded",diagnostic:"Constant nonzero gradient; no stationary point anywhere."};
    const M=H.map((r,i)=>[...r,neg(g[i]!)]);
    for(let i=0;i<3;i++){
      const pivot=M.findIndex((r,j)=>j>=i&&!isZero(r[i]!));if(pivot<0)return {...base,status:"unresolved",diagnostic:"Singular Hessian: stationary locus may have positive dimension; no isolation proof."};
      [M[i],M[pivot]]=[M[pivot]!,M[i]!];M[i]=M[i]!.map(v=>div(v,M[i]![i]!));
      for(let j=0;j<3;j++)if(j!==i){const k=M[j]![i]!;M[j]=M[j]!.map((v,h)=>sub(v,mul(k,M[i]![h]!)));}
    }
    const coords=M.map(r=>r[3]!) as [Q,Q,Q];let F=zero;
    for(const [k,v] of p){let t=v;for(let i=0;i<3;i++)for(let j=0;j<Number(k[i]);j++)t=mul(t,coords[i]!);F=add(F,t);}
    const point=coords.map(str) as [string,string,string],approximatePoint=coords.map(([n,d])=>Number(n)/Number(d)) as [number,number,number],within=coords.every((v,i)=>cmp(v,exactDouble(bounds[2*i]!))>=0n&&cmp(v,exactDouble(bounds[2*i+1]!))<=0n);
    const evidence={...base,point,approximatePoint:approximatePoint.every(Number.isFinite)?approximatePoint:null,fieldAtStationary:str(F)};
    return isZero(F)&&within?{...evidence,status:"isolated",diagnostic:"Exact F=0 and gradient=0; invertible constant Hessian proves this stationary zero is isolated and unique in the box."}:
      {...evidence,status:"excluded",diagnostic:isZero(F)?"The unique stationary zero lies outside the reference box.":"The unique stationary point is not on F=0; the zero level has no stationary singularity."};
  }catch{return {...base,status:"unsupported",diagnostic:"Certificate requires a bounded rational quadratic with integer literals and constant rational divisions."};}
}

type IntervalQ=readonly [Q,Q];
type BoxQ=readonly [IntervalQ,IntervalQ,IntervalQ];
const absQ=(x:Q)=>cmp(x,zero)<0n?neg(x):x;
const minQ=(a:Q,b:Q)=>cmp(a,b)<0n?a:b,maxQ=(a:Q,b:Q)=>cmp(a,b)>0n?a:b;
const containsZero=(a:IntervalQ)=>cmp(a[0],zero)<=0n&&cmp(a[1],zero)>=0n;
const iadd=(a:IntervalQ,b:IntervalQ):IntervalQ=>[add(a[0],b[0]),add(a[1],b[1])];
function imul(a:IntervalQ,b:IntervalQ):IntervalQ{
  const p=[mul(a[0],b[0]),mul(a[0],b[1]),mul(a[1],b[0]),mul(a[1],b[1])];
  return [p.reduce(minQ),p.reduce(maxQ)];
}
function pointPower(a:Q,n:number):Q{let r=one;for(let i=0;i<n;i++)r=mul(r,a);return r;}
function ipow(a:IntervalQ,n:number):IntervalQ{
  if(!n)return [one,one];const lo=pointPower(a[0],n),hi=pointPower(a[1],n);
  return n%2?[lo,hi]:[containsZero(a)?zero:minQ(lo,hi),maxQ(lo,hi)];
}
function enclose(p:Poly,b:BoxQ):IntervalQ{
  let total:IntervalQ=[zero,zero];for(const [k,v] of p){
    let t:IntervalQ=[v,v];for(let i=0;i<3;i++)t=imul(t,ipow(b[i]!,Number(k[i])));
    total=iadd(total,t);
  }return total;
}
function derivative(p:Poly,axis:number):Poly{
  const d:Poly=new Map();for(const [k,v] of p){const e=Number(k[axis]);if(!e||isZero(v))continue;
    const key=k.slice(0,axis)+(e-1)+k.slice(axis+1);d.set(key,mul(v,q(BigInt(e))));}return d;
}
function boxPoint(p:readonly Q[]):BoxQ{return p.map(x=>[x,x]) as unknown as BoxQ;}
const mid=(a:IntervalQ)=>div(add(a[0],a[1]),[2n,1n]);
function inBoxQ(p:readonly Q[],b:BoxQ){return p.every((x,i)=>cmp(x,b[i]![0])>=0n&&cmp(x,b[i]![1])<=0n);}
function dominant(h:Poly[][],b:BoxQ):boolean{
  // Every Hessian in the box has fixed diagonal signs and a strict row
  // dominance margin. The integral mean Hessian therefore remains invertible,
  // proving injectivity of grad F on the convex box, including saddle roots.
  return h.every((row,i)=>{
    const a=enclose(row[i]!,b);if(containsZero(a))return false;
    const lower=minQ(absQ(a[0]),absQ(a[1]));
    const other=row.reduce((s,p,j)=>{if(i===j)return s;const t=enclose(p,b);return add(s,maxQ(absQ(t[0]),absQ(t[1])));},zero);
    return cmp(lower,other)>0n;
  });
}
export type AtlasPolynomialCertificate={
  method:"exact-rational-polynomial-boxes-v1";sourceHash:string;status:"excluded"|"isolated"|"partial"|"unsupported";
  examined:number;excludedBoxes:number;unresolvedBoxes:number;
  points:readonly {coordinates:readonly string[];isolationBox:readonly (readonly string[])[]}[];
  unresolved:readonly (readonly (readonly string[])[])[];diagnostic:string;
};
/** Exact rational interval branch-and-bound, degree ≤8. A root is admitted
 * only when F and all partials are exact zero at a rational coordinate, and
 * the Hessian dominance test proves uniqueness on its isolating box. Exhausted
 * boxes are retained as unresolved; absence of a witness is not a proof. */
export function certifyAtlasPolynomialSingularities(document:SurfaceDocument,options:{maxDepth?:number;maxBoxes?:number}={}):AtlasPolynomialCertificate{
  const base={method:"exact-rational-polynomial-boxes-v1" as const,sourceHash:document.identity.structuralHash};
  const points:AtlasPolynomialCertificate["points"][number][]=[],unresolved:AtlasPolynomialCertificate["unresolved"][number][]=[];
  let examined=0,excludedBoxes=0,unresolvedBoxes=0;
  try{
    const maxDepth=options.maxDepth??12,maxBoxes=options.maxBoxes??512;
    if(!Number.isInteger(maxDepth)||maxDepth<0||maxDepth>14||!Number.isInteger(maxBoxes)||maxBoxes<1||maxBoxes>4096)throw Error("certificate budget");
    const {ast,bounds}=atlasImplicitSource(document),p=polynomial(ast,8),g=[0,1,2].map(i=>derivative(p,i)),h=g.map(a=>[0,1,2].map(i=>derivative(a,i)));
    const root:BoxQ=[0,1,2].map(i=>[exactDouble(bounds[2*i]!),exactDouble(bounds[2*i+1]!)]) as unknown as BoxQ;
    const stack:{box:BoxQ;depth:number}[]=[{box:root,depth:0}],seen:{p:Q[];box:BoxQ}[]=[],seeds:Q[][]=[];
    const strings=(b:BoxQ)=>b.map(a=>a.map(str));
    function residual(b:BoxQ){unresolvedBoxes++;if(unresolved.length<128)unresolved.push(strings(b));}
    while(stack.length){
      const {box:b,depth}=stack.pop()!;
      if(examined>=maxBoxes){residual(b);continue;}examined++;
      if([p,...g].some(a=>!containsZero(enclose(a,b)))){excludedBoxes++;continue;}
      const center=b.map(mid),candidates=[center,...seeds.filter(v=>inBoxQ(v,b))];
      const witness=candidates.find(v=>[p,...g].every(a=>isZero(enclose(a,boxPoint(v))[0])));
      if(witness&&!seeds.some(v=>v.every((t,i)=>cmp(t,witness[i]!)===0n))&&seeds.length<128)seeds.push(witness);
      if(witness&&dominant(h,b)){
        if(!seen.some(a=>a.p.every((t,i)=>cmp(t,witness[i]!)===0n))){seen.push({p:witness,box:b});points.push({coordinates:witness.map(str),isolationBox:strings(b)});}
        continue;
      }
      if(depth===maxDepth){residual(b);continue;}
      const lengths=b.map(a=>sub(a[1],a[0])),axis=lengths.reduce((best,l,i)=>cmp(l,lengths[best]!)>0n?i:best,0),m=center[axis]!;
      const left=b.slice() as IntervalQ[],right=b.slice() as IntervalQ[];
      left[axis]=[b[axis]![0],m];right[axis]=[m,b[axis]![1]];
      stack.push({box:right as unknown as BoxQ,depth:depth+1},{box:left as unknown as BoxQ,depth:depth+1});
    }
    const status=unresolvedBoxes?"partial":points.length?"isolated":"excluded";
    return {...base,status,examined,excludedBoxes,unresolvedBoxes,points,unresolved,
      diagnostic:unresolvedBoxes?"Exact exclusions and isolated rational witnesses; unresolved boxes may contain additional singularities.":"Exact rational box cover: all stationary zeros accounted for within the reference box."};
  }catch{return {...base,status:"unsupported",examined,excludedBoxes,unresolvedBoxes,points:[],unresolved:[],diagnostic:"Requires degree ≤8 rational polynomial, integer AST literals, constant rational divisors and bounded exact arithmetic."};}
}
