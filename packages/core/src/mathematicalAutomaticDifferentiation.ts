import {evaluateNativeBinarySpecialFunction,nativeBinarySpecialFunctionArgumentDerivatives,type NativeBinarySpecialFunction} from "./nativeSpecialFunctionsBinary";
import {nativeSpecialFunctionDerivatives} from "./nativeSpecialFunctions";
import type { MathematicalFunction } from "./mathematicalAst";

/** Internal forward-mode jet executor. The C01 compiler owns the opcode stream and real-value semantics. */
export const MATHEMATICAL_AD_LIMITS = Object.freeze({ maxVariables: 16, maxOutputs: 32, maxWork: 2000000 });
export type MathematicalADOrder = 1 | 2;
export type MathematicalADBudget = Readonly<{ order?: MathematicalADOrder; maxWork?: number; deadlineMs?: number; signal?: AbortSignal }>;
export type MathematicalADCode = "invalid-input" | "missing-binding" | "non-finite" | "domain" | "singularity" | "assumption" | "unsupported" | "limit" | "cancelled" | "nondifferentiable";
export type MathematicalADDiagnostic = Readonly<{ code: MathematicalADCode; message: string; instruction: number | null; operation: string | null }>;
type ADMetadata = Readonly<{ schemaVersion: 1; method: "forward-dual"; precision: "binary64"; exact: false; variables: readonly string[];
  order: MathematicalADOrder; operations: number; work: number }>;
export type MathematicalADResult = ADMetadata & (
  Readonly<{ status: "value"; value: number; gradient: readonly number[]; hessian: readonly (readonly number[])[] | null; diagnostic: null }> |
  Readonly<{ status: "invalid" | "unsupported" | "limit" | "cancelled" | "undefined"; value: null; gradient: null; hessian: null; diagnostic: MathematicalADDiagnostic }>
);
export type MathematicalADVectorResult = ADMetadata & (
  Readonly<{ status: "value"; values: readonly number[]; jacobian: readonly (readonly number[])[]; hessians: readonly (readonly (readonly number[])[])[] | null; component: null; diagnostic: null }> |
  Readonly<{ status: "invalid" | "unsupported" | "limit" | "cancelled" | "undefined"; values: null; jacobian: null; hessians: null; component: number | null; diagnostic: MathematicalADDiagnostic }>
);
export type NumericInstruction =
  | { kind: "constant"; value: number; imaginary?: boolean }
  | { kind: "symbol"; slot: number }
  | { kind: "add" | "multiply" | "divide" | "power" }
  | { kind: "negate" }
  | { kind: "call"; name: MathematicalFunction }
  | { kind: "binary-call"; name:NativeBinarySpecialFunction };

export class MathematicalADError extends Error {
  readonly code: MathematicalADCode;
  constructor(code: MathematicalADCode, message: string) { super(message); this.code = code; }
}
const fail = (code: MathematicalADCode, message: string): never => { throw new MathematicalADError(code, message); };
const finite = (x: number) => Number.isFinite(x) ? x === 0 ? 0 : x : fail("non-finite", "Nonfinite derivative intermediate or result.");
const primal = (x: number) => Number.isFinite(x) ? x : fail("non-finite", "Nonfinite numerical intermediate or result.");
const branch = (reason: string): never => fail("nondifferentiable", reason);
type Jet = { value: number; gradient: number[]; hessian: number[][] | null; active: boolean };
type Binary = "add" | "multiply" | "divide" | "power";

export function createMathematicalJetMachine(n: number, order: MathematicalADOrder,
  realCall: (name: MathematicalFunction, x: number) => number,
  realBinary: (kind: Binary, a: number, b: number) => number) {
  const make = (value: number, active: boolean, gradient: (i: number) => number = () => 0,
    hessian: (i: number, j: number, g: number[]) => number = () => 0): Jet => {
    const g = Array.from({ length: n }, (_, i) => finite(gradient(i)));
    const h = order === 2 ? Array.from({ length: n }, () => Array<number>(n).fill(0)) : null;
    if (h) for (let i = 0; i < n; i++) for (let j = i; j < n; j++) h[j][i] = h[i][j] = finite(hessian(i, j, g));
    return { value: primal(value), gradient: g, hessian: h, active };
  };
  const seed = (value: number, index = -1): Jet => make(value, index >= 0, i => i === index ? 1 : 0);
  const chain = (a: Jet, value: number, first: number, second: number): Jet => {
    if (!a.active) return seed(value);
    finite(first); if (order === 2) finite(second);
    return make(value, true, i => first * a.gradient[i],
      (i,j) => first*a.hessian![i][j] + second*a.gradient[i]*a.gradient[j]);
  };
  const negate = (a: Jet) => chain(a, -a.value, -1, 0);
  const call = (name: MathematicalFunction, a: Jet): Jet => {
    const x = a.value, v = primal(realCall(name, x));
    if (!a.active) return seed(v);
    let first: number, second = 0;
    switch (name) {
      case "elliptick":case "elliptice":case "besselj0":case "besselj1":case "besseli0":case "besseli1":case "airyai":case "airybi":case "gamma":case "loggamma":case "si":case "ci":case "fresnelc":case "fresnels":case "erf":case "erfc": [first,second]=nativeSpecialFunctionDerivatives(name,x);break;
      case "floor":
        if (Number.isInteger(x)) return branch("Floor is discontinuous at integers.");
        first = 0; break;
      case "sign":
        if (x === 0) return branch("Sign is discontinuous at zero.");
        first = 0; break;
      case "asinh": case "acosh":
        if (name === "acosh" && x === 1) return branch("Acosh has no finite derivative at 1.");
        first = name === "asinh" ? 1/Math.hypot(1,x) : 1/Math.sqrt(x-1)/Math.sqrt(x+1);
        second = -(x*first)*first*first; break;
      case "sinc":
        if (Math.abs(x) < .02) {
          first = x*(-1/3 + x*x*(1/30 + x*x*(-1/840 + x*x/45360)));
          second = -1/3 + x*x*(1/10 + x*x*(-1/168 + x*x/6480));
        } else {
          first = (Math.cos(x)-v)/x;
          second = -v-2*first/x;
        }
        break;
      case "sin": first = Math.cos(x); second = -v; break;
      case "cos": first = -Math.sin(x); second = -v; break;
      case "tan": first = 1 + v*v; second = 2*v*first; break;
      case "sinh": first = Math.cosh(x); second = v; break;
      case "cosh": first = Math.sinh(x); second = v; break;
      case "tanh": {
        const q = Math.exp(-2*Math.abs(x)); first = Math.exp(Math.log(4)-2*Math.abs(x))/((1+q)*(1+q)); second = -2*v*first; break;
      }
      case "exp": first = second = v; break;
      case "ln": case "log2": case "log10":
        first = (1/x)/(name === "ln" ? 1 : name === "log2" ? Math.LN2 : Math.LN10); second = -first/x; break;
      case "sqrt":
        if (x === 0) return branch("Square root at an active zero argument; no regular real branch is established.");
        first = 0.5/v; second = -(first/x)/2; break;
      case "abs":
        if (x === 0) return branch("Absolute value at an active zero argument; differentiability is not established.");
        first = Math.sign(x); break;
      case "asin": case "acos": {
        if (Math.abs(x) === 1) return branch(name + " at an active real-domain endpoint.");
        const d = (1-x)*(1+x); first = (name === "asin" ? 1 : -1)/Math.sqrt(d); second = first*x/d; break;
      }
      case "atan":
        first = Math.abs(x) > 1 ? (1/x)*(1/x)/(1+(1/x)*(1/x)) : 1/(1+x*x);
        second = -2*(x*first)*first; break;
    }
    return chain(a, v, first, second);
  };
  const binary = (kind: Binary, a: Jet, b: Jet): Jet => {
    const x = a.value, y = b.value, v = primal(realBinary(kind, x, y));
    if (!a.active && !b.active) return seed(v);
    if (kind === "add") return make(v, true, i => a.gradient[i]+b.gradient[i],
      (i,j) => a.hessian![i][j]+b.hessian![i][j]);
    if (kind === "multiply") return make(v, true, i => a.gradient[i]*y+x*b.gradient[i],
      (i,j) => a.hessian![i][j]*y+x*b.hessian![i][j]+a.gradient[i]*b.gradient[j]+a.gradient[j]*b.gradient[i]);
    if (kind === "divide") return make(v, true, i => (a.gradient[i]-v*b.gradient[i])/y,
      (i,j,g) => (a.hessian![i][j]-v*b.hessian![i][j]-g[i]*b.gradient[j]-g[j]*b.gradient[i])/y);
    // A real variable exponent at a negative base lacks an open regular real branch.
    if (x < 0 && b.active) return branch("Active exponent at a negative real base; no regular real branch.");
    if (x === 0) {
      if (!a.active) return seed(v); // identically zero with locally positive exponent
      if (b.active || !Number.isInteger(y)) return branch("Active zero base with a nonconstant or noninteger exponent.");
    }
    if (!b.active) {
      if (y === 0) return chain(a,v,0,0);
      if (y === 1) return chain(a,v,1,0);
      const first=y*Math.pow(x,y-1), second=order===2 ? y===2 ? 2 : y*(y-1)*Math.pow(x,y-2) : 0;
      return chain(a,v,first,second);
    }
    // Both partial derivatives are computed only for structurally active inputs.
    const log=Math.log(x), fx=a.active?finite(y===0?0:y===1?1:y*Math.pow(x,y-1)):0, fy=finite(v*log);
    const fxx=order===2&&a.active?finite(y===0||y===1?0:y*(y-1)*Math.pow(x,y-2)):0;
    const fxy=order===2&&a.active?finite(Math.pow(x,y-1)+fx*log):0;
    const fyy=order===2?finite(fy*log):0;
    return make(v,true,i=>fx*a.gradient[i]+fy*b.gradient[i],
      (i,j)=>fx*a.hessian![i][j]+fy*b.hessian![i][j]+fxx*a.gradient[i]*a.gradient[j]+
        fxy*(a.gradient[i]*b.gradient[j]+a.gradient[j]*b.gradient[i])+fyy*b.gradient[i]*b.gradient[j]);
  };
  const binaryCall=(name:NativeBinarySpecialFunction,a:Jet,b:Jet):Jet=>{
    const v=evaluateNativeBinarySpecialFunction(name,a.value,b.value);
    if(!Number.isFinite(v))return fail("domain","Outside bounded real binary special-function domain: "+name);
    if(!a.active&&!b.active)return seed(v);
    const d=nativeBinarySpecialFunctionArgumentDerivatives(name,a.value,b.value);
    if(!d||(d.argument===0?b.active:a.active))return fail("unsupported","Unqualified active argument of "+name);
    return chain(d.argument===0?a:b,v,d.first,d.second);
  };
  return { seed, negate, call, binary,binaryCall };
}
