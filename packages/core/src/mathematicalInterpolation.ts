/** Piecewise interpolation on strictly increasing finite knots. No extrapolation. */
export const MATHEMATICAL_INTERPOLATION_LIMITS = Object.freeze({ maxKnots: 2048 });
export type MathematicalInterpolationPoint = Readonly<{ x: number; y: number }>;
export type MathematicalSplineBoundary = Readonly<{ kind: "natural" }> | Readonly<{ kind: "clamped"; leftSlope: number; rightSlope: number }>;
export type MathematicalInterpolationOptions = Readonly<{ method: "linear" } | { method: "cubic"; boundary: MathematicalSplineBoundary }>;
export type MathematicalInterpolationSegment = Readonly<{
  left: number; right: number; coefficients: readonly [number, number, number, number];
}>;
export type MathematicalInterpolation = Readonly<{
  schemaVersion: 1; precision: "binary64"; exact: false; method: "linear" | "cubic"; boundary: MathematicalSplineBoundary | null;
  knots: readonly MathematicalInterpolationPoint[]; segments: readonly MathematicalInterpolationSegment[];
  maximumKnotResidual: number; maximumFirstDerivativeJump: number | null; maximumSecondDerivativeJump: number | null;
  maximumBoundaryResidual: number | null;
}>;
export type MathematicalInterpolationResult = Readonly<{ status: "value"; interpolant: MathematicalInterpolation }> |
  Readonly<{ status: "invalid" | "unsupported" | "limit" | "unconverged"; reason: string; interpolant: null }>;
class InterpolationError extends Error {
  readonly status: Exclude<MathematicalInterpolationResult["status"],"value">;
  constructor(status: InterpolationError["status"],message:string){super(message);this.status=status;}
}
const fail=(status:InterpolationError["status"],message:string):never=>{throw new InterpolationError(status,message);};
const finite=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const checked=(x:number)=>finite(x)?x:fail("unconverged","non-finite-arithmetic");
const data=(v:unknown,k:string):unknown=>{
  if(v===null||typeof v!=="object"||(Object.getPrototypeOf(v)!==Object.prototype&&Object.getPrototypeOf(v)!==null))return fail("invalid","expected-data-record");
  const d=Object.getOwnPropertyDescriptor(v,k);return d&&"value"in d?d.value:fail("invalid","expected-data-field");
};
function evaluateSegment(s:MathematicalInterpolationSegment,x:number){
  const h=s.right-s.left,t=(x-s.left)/h,[a,b,c,d]=s.coefficients;
  return {value:checked(((d*t+c)*t+b)*t+a),firstDerivative:checked(((3*d*t+2*c)*t+b)/h),secondDerivative:checked((6*d*t+2*c)/h/h)};
}
/** Interpolate in local normalized coordinate t=(x-left)/(right-left).
 * Cubic solves the diagonally dominant tridiagonal second-derivative system.
 */
export function createMathematicalInterpolation(points:readonly MathematicalInterpolationPoint[],options:MathematicalInterpolationOptions):MathematicalInterpolationResult{
  try {
    if(!Array.isArray(points)||Object.getPrototypeOf(points)!==Array.prototype||points.length<2)fail("invalid","at-least-two-knots");
    if(points.length>MATHEMATICAL_INTERPOLATION_LIMITS.maxKnots)fail("limit","knot-limit");
    if(Reflect.ownKeys(points).length!==points.length+1)fail("invalid","expected-dense-knots");
    const knots=Array.from({length:points.length},(_,i)=>{
      const d=Object.getOwnPropertyDescriptor(points,String(i));
      if(!d||!("value"in d))return fail("invalid","expected-dense-knots");
      const x=data(d.value,"x"),y=data(d.value,"y");
      return finite(x)&&finite(y)?{x,y}:fail("invalid","non-finite-knot");
    });
    if(options.method!=="linear"&&options.method!=="cubic")fail("unsupported","unsupported-method");
    const n=knots.length,h=knots.slice(1).map((p,i)=>{
      const dx=p.x-knots[i].x;if(!(dx>0))return fail("invalid","knots-must-be-strictly-increasing");return checked(dx);
    });
    const delta=knots.slice(1).map((p,i)=>checked(p.y-knots[i].y));
    const slopes=delta.map((d,i)=>checked(d/h[i]));
    let boundary:MathematicalSplineBoundary|null=null;
    const second=Array<number>(n).fill(0);
    if(options.method==="cubic"){
      const b=options.boundary;
      if(!b||(b.kind!=="natural"&&b.kind!=="clamped"))fail("invalid","explicit-boundary-required");
      if(b.kind==="clamped"&&(!finite(b.leftSlope)||!finite(b.rightSlope)))fail("invalid","finite-clamped-slopes-required");
      boundary=b.kind==="natural"?{kind:"natural"}:{kind:"clamped",leftSlope:b.leftSlope,rightSlope:b.rightSlope};
      // Divide interior rows by h_left+h_right using scaled weights. Diagonal is 2.
      const sub=Array<number>(n).fill(0),diag=Array<number>(n).fill(2),sup=Array<number>(n).fill(0),rhs=Array<number>(n).fill(0);
      for(let i=1;i<n-1;i++){
        const span=checked(h[i-1]+h[i]);sub[i]=h[i-1]/span;sup[i]=h[i]/span;
        rhs[i]=checked(6*checked((slopes[i]-slopes[i-1])/span));
      }
      if(b.kind==="natural"){diag[0]=diag[n-1]=1;}
      else {sup[0]=sub[n-1]=1;rhs[0]=checked(6*checked((slopes[0]-b.leftSlope)/h[0]));rhs[n-1]=checked(6*checked((b.rightSlope-slopes[n-2])/h[n-2]));}
      for(let i=1;i<n;i++){
        const f=sub[i]/diag[i-1];diag[i]=checked(diag[i]-f*sup[i-1]);rhs[i]=checked(rhs[i]-f*rhs[i-1]);
        if(diag[i]<=0)fail("unconverged","spline-pivot");
      }
      second[n-1]=checked(rhs[n-1]/diag[n-1]);
      for(let i=n-2;i>=0;i--)second[i]=checked((rhs[i]-sup[i]*second[i+1])/diag[i]);
    }
    const segments:MathematicalInterpolationSegment[]=h.map((width,i)=>{
      const l=options.method==="cubic"?checked(second[i]*width*width/6):0,r=options.method==="cubic"?checked(second[i+1]*width*width/6):0;
      return {left:knots[i].x,right:knots[i+1].x,coefficients:[knots[i].y,checked(delta[i]-2*l-r),checked(3*l),checked(r-l)]};
    });
    let maximumKnotResidual=0,firstJump=0,secondJump=0,firstScale=0,secondScale=0;
    segments.forEach((s,i)=>{
      const left=evaluateSegment(s,s.left),right=evaluateSegment(s,s.right);
      maximumKnotResidual=Math.max(maximumKnotResidual,checked(Math.abs(left.value-knots[i].y)),checked(Math.abs(right.value-knots[i+1].y)));
      firstScale=Math.max(firstScale,Math.abs(left.firstDerivative),Math.abs(right.firstDerivative));
      secondScale=Math.max(secondScale,Math.abs(left.secondDerivative),Math.abs(right.secondDerivative));
      if(i){
        const previous=evaluateSegment(segments[i-1],s.left);
        firstJump=Math.max(firstJump,checked(Math.abs(previous.firstDerivative-left.firstDerivative)));
        secondJump=Math.max(secondJump,checked(Math.abs(previous.secondDerivative-left.secondDerivative)));
      }
    });
    const first=evaluateSegment(segments[0],knots[0].x),last=evaluateSegment(segments[n-2],knots[n-1].x);
    const boundaryResidual=boundary?.kind==="natural"?Math.max(Math.abs(first.secondDerivative),Math.abs(last.secondDerivative)):
      boundary?.kind==="clamped"?checked(Math.max(Math.abs(first.firstDerivative-boundary.leftSlope),Math.abs(last.firstDerivative-boundary.rightSlope))):null;
    // Verify the produced coefficients, rather than merely returning the solved system.
    const relative=(error:number,scale:number)=>scale?error/scale:error===0?0:Infinity;
    const valueScale=Math.max(...knots.map(p=>Math.abs(p.y)));
    const boundaryScale=boundary?.kind==="clamped"?Math.max(firstScale,Math.abs(boundary.leftSlope),Math.abs(boundary.rightSlope)):secondScale;
    if(relative(maximumKnotResidual,valueScale)>1e-10 || (options.method==="cubic" &&
      (relative(firstJump,firstScale)>1e-10 || relative(secondJump,secondScale)>1e-10 ||
      relative(boundaryResidual!,boundaryScale)>1e-10)))fail("unconverged","interpolation-verification-residual");
    return {status:"value",interpolant:{schemaVersion:1,precision:"binary64",exact:false,method:options.method,boundary,knots,segments,maximumKnotResidual,
      maximumFirstDerivativeJump:options.method==="cubic"?firstJump:null,maximumSecondDerivativeJump:options.method==="cubic"?secondJump:null,maximumBoundaryResidual:boundaryResidual}};
  }catch(e){return {status:e instanceof InterpolationError?e.status:"invalid",reason:e instanceof InterpolationError?e.message:"invalid-request",interpolant:null};}
}
export type MathematicalInterpolationEvaluation=Readonly<{status:"value";value:number;firstDerivative:number|null;secondDerivative:number|null;segment:number}>|
  Readonly<{status:"invalid"|"unsupported"|"unconverged";reason:string}>;
/** Evaluates a produced interpolant; at interior linear knots the derivative is undefined unless the adjacent slopes agree. */
export function evaluateMathematicalInterpolation(interpolant:MathematicalInterpolation,x:number):MathematicalInterpolationEvaluation{
  try{
    if(!finite(x))return {status:"invalid",reason:"non-finite-query"};
    const segments=interpolant.segments;
    if(!segments.length||segments.length>=MATHEMATICAL_INTERPOLATION_LIMITS.maxKnots)return {status:"invalid",reason:"invalid-interpolant"};
    if(x<segments[0].left||x>segments[segments.length-1].right)return {status:"unsupported",reason:"extrapolation-disabled"};
    let lo=0,hi=segments.length-1;
    while(lo<hi){const mid=Math.floor((lo+hi+1)/2);if(x>=segments[mid].left)lo=mid;else hi=mid-1;}
    const r=evaluateSegment(segments[lo],x);
    const kink=interpolant.method==="linear"&&lo>0&&x===segments[lo].left&&evaluateSegment(segments[lo-1],x).firstDerivative!==r.firstDerivative;
    return {status:"value",value:r.value,firstDerivative:kink?null:r.firstDerivative,secondDerivative:kink?null:r.secondDerivative,segment:lo};
  }catch(e){return {status:"unconverged",reason:e instanceof Error?e.message:"invalid-interpolant"};}
}
